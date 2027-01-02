// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-3553: the card a story is told on. "<Name> tells you a story", the title, the telling,
 * and, where the teller sends you to somebody, a Find key for them. Another story asks the
 * same person again; X (or Escape) closes. On a phone it is a sheet along the bottom.
 *
 * Nothing here knows the town: main.js hands it what to do. tools/test_tales.mjs drives it
 * with a fake document.
 */

import { iconSvg } from './menu-icons.js';
import { readingTabs, forgetAge } from './reading-level.js';
import { openerOf, giveBack, focusHeading } from './card-a11y.js';
import { foldAndMove } from './card-move.js';
import { checkSavedVoices, naturalVoiceEnabled, useNaturalVoice, clearNaturalReplay } from './encounter-reader.js';

// The same button owns setup and playback. Only an explicit, labelled tap can
// download speech files. Closing the card also cancels work before the first word.
function storyReader({ doc, make, keys, said, soundOn, enable, prime, stop }) {
  const status = make('span', 'tale-voice-status');
  status.id = 'tale-voice-status';
  status.setAttribute('role', 'status');
  const listen = make('button', 'tale-key tale-listen');
  listen.type = 'button';
  listen.setAttribute('aria-describedby', status.id);
  keys.append(status, listen);
  let active, setup, current;
  const paint = (label, text = '') => {
    listen.textContent = label;
    status.textContent = text;
  };
  function cancel() {
    const previous = active;
    active = setup = null;
    if (previous) {
      previous.abort();
      stop();
    }
    paint(soundOn() ? 'Listen' : 'Enable sound & listen');
  }
  async function read(manual) {
    const choice = manual && setup;
    cancel();
    if (!current || doc.hidden || (!manual && !soundOn())) return;
    const job = active = new AbortController();
    const { signal } = job;
    const finish = (label, text) => {
      if (signal.aborted) return;
      active = null;
      job.abort();
      paint(label, text);
    };
    doc.addEventListener?.('visibilitychange', () => { if (doc.hidden && !signal.aborted) cancel(); }, { signal });
    paint('Cancel', 'Preparing voice…');
    try {
      if (!soundOn()) await enable();
      if (signal.aborted) return;
      if (!soundOn()) return finish('Enable sound & listen');
      prime();
      if (choice) {
        await choice.engine.prepareNeural({ signal, allowDownload: choice.download,
          status(text) { if (!signal.aborted) status.textContent = text; } });
        if (signal.aborted || !soundOn()) return finish('Enable sound & listen');
        useNaturalVoice(true);
      } else if (naturalVoiceEnabled()) await checkSavedVoices();
      if (signal.aborted) return;
      const { personId, texts, life } = current;
      const accepted = await said(personId, texts, {
        readFull: true, biography: life,
        onStart() { if (!signal.aborted) paint('Stop voice'); },
        onEnd({ reason }) {
          if (!soundOn()) finish('Enable sound & listen');
          else if (reason === 'ended') finish('Hear again');
          else if (reason === 'stopped') finish('Listen');
          else finish('Try voice again', 'The reading was interrupted.');
        },
      });
      if (accepted || signal.aborted) return;
      if (!soundOn()) return finish('Enable sound & listen');
      const engine = await import('./encounter-neural.js');
      const mode = await engine.neuralOption();
      if (signal.aborted) return;
      if (mode === 'unavailable') return finish('Try voice again', 'Natural voices need a supported browser and a secure connection.');
      const download = mode === 'download';
      if (!download && naturalVoiceEnabled()) return finish('Try voice again', 'The reading could not start.');
      setup = { engine, download };
      finish(download ? 'Download · ' + engine.downloadMB + ' MB' : 'Use saved voices',
        'Natural voices replace the recorded cast for stories and Talk in every year.');
    } catch {
      finish('Try voice again', 'Couldn’t start the voice. Check your connection or storage.');
    }
  }
  listen.addEventListener('click', () => { if (active) cancel(); else void read(true); });
  return {
    show(personId, texts, life) { current = { personId, texts, life }; void read(false); },
    close() { current = null; cancel(); clearNaturalReplay(); },
  };
}

/**
 * @param {object} o
 * @param {Document} [o.doc]
 * @param {HTMLElement} [o.parent]                      where the card lives (document.body)
 * @param {(personId: string) => (true|string)} [o.canFind]  true, or why they cannot be found now
 * @param {(personId: string) => void} [o.find]
 * @param {() => void} [o.another]                      ask the same teller for another story
 * @param {() => void} [o.closed]                       told once the card is put away
 * @param {boolean} [o.readFull]  read the displayed text even for lives without recorded segments
 * @param {object} [o.reader]   controls for waking and stopping the scene's speech
 * @param {(personId: string, texts: string[], options: object) => Promise<boolean>} [o.said]   the telling's paragraphs as
 *        shown, to be said aloud where they are recorded (T-3553, street-talk.js speak)
 */
export function createTaleCard({ doc = globalThis.document, parent = null, canFind = () => true,
  find = () => {}, another = () => {}, closed = () => {}, said = () => {}, readFull = false, reader = null } = {}) {
  const make = (tag, cls, text) => { const n = doc.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const card = make('section', 'tale-card');
  card.hidden = true;
  card.setAttribute('role', 'dialog');
  // T-3671: named by its title once one is shown (4.1.2); "A story" until then.
  card.setAttribute('aria-label', 'A story');
  const head = make('div', 'tale-head');
  const tag = make('span', 'tale-tag', 'Story');
  const who = make('span', 'tale-who');
  who.id = 'tale-card-who';
  const shut = make('button', 'tale-close', '×');
  shut.type = 'button';
  shut.setAttribute('aria-label', 'Close the story');
  head.append(tag, who, shut);
  // T-3978: the card folds to its head and is moved by it, as the jaunt panel folds.
  const moves = foldAndMove(card, head, { doc, what: 'story', before: shut });
  const persona = make('p', 'ask-persona');
  persona.hidden = true;
  const title = make('h3', 'tale-title');
  title.id = 'tale-card-title';
  const body = make('div', 'tale-body');
  const note = make('p', 'tale-note');
  const keys = make('div', 'tale-keys');
  const reading = readFull && reader ? storyReader({ doc, make, keys, said, ...reader }) : null;
  const findKey = make('button', 'tale-key tale-find');
  findKey.type = 'button';
  const againKey = make('button', 'tale-key tale-again');
  againKey.type = 'button';
  againKey.innerHTML = `${iconSvg('story', 16)}<span>Another story</span>`;
  keys.append(findKey, againKey);
  card.append(head, persona, title, body, note, keys);
  (parent ?? doc.body).append(card);

  let showing = null;
  // The reading table can arrive after the card opens, or the reader can switch tabs.
  // Observe only the story paragraphs, never the title, manner or controls.
  let paragraphs = [], previous = [];
  function readShown() {
    if (!showing) return;
    const texts = paragraphs.map(n => n.textContent);
    if (previous.length === texts.length && texts.every((t, i) => t === previous[i])) return;
    previous = texts;
    if (reading) reading.show(showing.personId, texts, showing.life);
    else said(showing.personId, texts, { readFull: true });
  }
  const changes = readFull && globalThis.MutationObserver ? new MutationObserver(readShown) : null;
  let opener = null;
  function close() {
    if (card.hidden) return;
    const active = doc.activeElement;
    const focusHere = !active || active === doc.body || !!card.contains?.(active);
    card.hidden = true;
    const was = showing;
    showing = null;
    reading?.close();
    changes?.disconnect();
    paragraphs = []; previous = [];
    closed(was);
    // 2.4.3: focus back to what opened the story, or the scene.
    if (focusHere) giveBack(opener, doc);
    opener = null;
  }
  shut.addEventListener('click', close);
  againKey.addEventListener('click', () => { if (showing) another(showing); });
  findKey.addEventListener('click', () => {
    const p = showing?.tale?.meet?.person;
    if (p && canFind(p) === true) { find(p); }
  });
  doc.addEventListener?.('keydown', (ev) => {
    if (!card.hidden && ev.key === 'Escape') { ev.stopPropagation?.(); close(); }
  }, true);

  return {
    el: card,
    get open() { return !card.hidden; },
    get showing() { return showing; },
    /**
     * @param {object} o
     * @param {string} o.teller     their name
     * @param {string} o.personId
     * @param {object} o.tale       { id, title, text[], meet? }
     * @param {boolean} [o.own]     one of their own stories
     * @param {boolean} [o.life]    their own life (Tell me your story): no Another story
     * @param {{label: string, who: string}} [o.persona]   their temperament and who they are
     * @param {string} [o.manner]   how they come to the telling
     */
    show({ teller, personId, tale, own = false, life = false, persona: p = null, manner = '' }) {
      showing = { teller, personId, tale, own, life };
      const self = { m: 'himself', f: 'herself' }[p?.sex] ?? 'themselves';
      who.textContent = life ? `${teller || 'Someone'} tells you about ${self}` : `${teller || 'Someone'} tells you a story`;
      tag.textContent = life ? 'Their story' : 'Story';
      againKey.hidden = life;
      persona.textContent = [p?.label, p?.who].filter(Boolean).join('. ').replace(/\.\./g, '.');
      persona.hidden = !persona.textContent;
      title.textContent = tale.title;
      const told = tale.text.map((t) => make('p', null, t));
      body.replaceChildren(...(manner ? [make('p', 'ask-manner', manner)] : []), ...told);
      note.textContent = tale.note ? tale.note : life
        ? 'A reconstructed life, told from what their record gives: where they were born, their work, their household and their age.'
        : own
        ? 'A reconstructed telling, from what is known of their life.'
        : 'A reconstructed telling, true to their time and their kind of work.';
      const meet = tale.meet;
      findKey.hidden = !meet;
      if (meet) {
        const ok = canFind(meet.person);
        findKey.disabled = ok !== true;
        findKey.title = ok === true ? `Find ${meet.name} in town` : String(ok);
        findKey.innerHTML = `${iconSvg('walk', 16)}<span>Find ${meet.name}</span>`;
        if (ok !== true) findKey.append(make('small', 'tale-why', ok));
      }
      // T-3645: the story at the reader's age, where it is told at more than one; a new story
      // opens at their age again.
      forgetAge(card);
      readingTabs(card, { after: title });
      if (card.hidden) opener = openerOf(card);
      card.removeAttribute?.('aria-label');
      card.setAttribute('aria-labelledby', `${who.id} ${title.id}`);
      card.hidden = false;
      moves.shown();
      body.scrollTop = 0;
      card.scrollTop = 0;
      // 2.4.3: the story's title takes focus, so it is read first and Tab goes on into the card.
      focusHeading(title);
      if (readFull) {
        changes?.disconnect();
        paragraphs = told;
        previous = [];
        for (const p of told) changes?.observe(p, { characterData: true, childList: true, subtree: true });
        readShown();
      } else {
        // Callers without a full reader can still request the recorded segments.
        said(personId, Array.isArray(tale.say) ? tale.say : told.map(n => n.textContent));
      }
      return card;
    },
    close,
  };
}
