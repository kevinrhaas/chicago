// SPDX-License-Identifier: GPL-3.0-or-later
// One visit, one speaker. Only loaded after choosing Talk. The game owns sound,
// person records, day schedules and navigation. The journal owns durable effects.
import { dialogueTurn } from './encounter-dialogue.js';
import { beginPerformance } from './human-performance.js';
import { journalFor, nextStep, destinationFor } from './encounter-journal.js';
import { readTeller, tellerRowOf } from './tales.js';
import { lifeFacts } from './life-story.js';
import { extraClass } from './stand-ins.js';
import { iconSvg } from './menu-icons.js';
import { loadPilot, localLab, playTurn } from './conversation-stream.js';
import { giveBack } from './card-a11y.js';

const style = new URL('../css/encounter.css', import.meta.url);
function sheet(doc) {
  if (doc.getElementById('encounter-style')) return;
  const link = doc.createElement('link');
  link.id = 'encounter-style';
  link.rel = 'stylesheet';
  link.href = style.href;
  doc.head.append(link);
}

export function speakerContext({ thing, scene, model, lib, date, hour, fire, destination, routine }) {
  const actor = thing.actor;
  const personId = thing.personId ?? actor?.personId ?? actor?.extraId ?? thing.id;
  const entry = tellerRowOf(lib, personId, date);
  const who = entry ? readTeller(entry) : extraClass(personId);
  // Use the same card age as the dialogue, including a dated age fact.
  // A broad age band gives a register at most. Its lower bound can be zero
  // even for schoolchildren. Explicit null keeps it out of the infant guard.
  const band = model?.ageSpan > 1;
  const registerAge = band ? (model.age >= 16 ? model.age : null) : actor?.person?.age;
  const age = lifeFacts(model).age ?? who?.age ?? registerAge;
  // The same small rig can stand for a toddler or an older child. Preserve
  // the teller's distinction even when their numerical age is unknown.
  const childBand = band && Number.isFinite(model.age) && model.age + model.ageSpan < 16;
  const sex = who?.sex ?? model?.sex ?? actor?.person?.sex ?? actor?.identity?.person?.sex;
  const asset = actor?.instance?.appearance?.asset_id ?? '';
  // Without a tale, the day roster identifies older children who borrow
  // an adult outfit. An unknown child in the smallest rig gets short lines.
  const childRoutine = !entry && ['girl', 'lad', 'child'].includes(routine);
  const smallRig = /(?:^|_)(?:toddler|baby|infant)(?:_|$)/i.test(asset);
  const toddler = who?.roles?.includes('toddler') ? true : who?.roles?.includes('child') ? false
    : !entry && age == null && smallRig ? true : undefined;
  const role = actor?.identity?.role?.title ?? actor?.identity?.role ?? actor?.identity?.profile?.title ?? asset;
  return { scene, personId, name: model?.name || thing.name || actor?.person?.name || 'A passerby',
    model, lib, date, hour, fire, role, destination, age, sex, toddler,
    child: !!who?.child || childRoutine || childBand || (Number.isFinite(age) && age < 16) || /(?:^|_)(?:child|girl|boy|toddler|infant)(?:_|$)/.test(asset) };
}

// The mouth driver for a spoken line is the audio clock. A silent reading has
// its own score. Neither a late clip nor a cancellation may restart an old reply.
export function turnPlayer(actor, speech, who, reducedMotion, visitor) {
  const performance = beginPerformance(actor, { reducedMotion, visitor });
  let version = 0, streamed = null;
  function stop() {
    version++;
    streamed?.abort(); streamed = null;
    speech?.stop();
    performance.listen();
  }
  return {
    stop,
    end() { stop(); performance.end(); },
    // Explicit rehearsal turns share the same interrupt and performance
    // owner as recorded lines. The server has no access to the journal.
    async rehearse(request, output, active, present, status) {
      stop();
      const ticket = version;
      const controller = streamed = new AbortController();
      const valid = () => ticket === version && active();
      let turn;
      status('waiting');
      try {
        await playTurn({ ...request, output, signal:controller.signal,
          onLine(packet) {
            if (!valid()) { controller.abort(); return; }
            turn = { text:packet.text, lines:[packet.text], gesture:'explain',
              emotion:packet.emotion, delivery:packet.delivery === 'chat' ? 'talk' : packet.delivery,
              effects:[], intent:'answer', rehearsal:request, basis:packet.basis };
            present(turn,packet.topic);
          },
          onStart({text,duration,audioTime}) {
            if (!valid()) { controller.abort(); return; }
            performance.speak({...turn,text,duration,audioTime});
            status('speaking');
          },
        });
        if (valid()) {
          performance.listen();
          status(output?.audible ? 'done' : 'caption');
        }
      } catch {
        if (valid()) {
          performance.listen();
          status(turn ? 'caption' : 'unavailable');
        }
      } finally {
        if (streamed === controller) streamed = null;
      }
    },
    async play(turn, status) {
      stop();
      const ticket = version;
      const current = () => ticket === version;
      const { delivery, emotion } = turn;
      let started = false;
      const silent = () => {
        if (!current() || started) return;
        performance.speak(turn);
        status('caption');
      };
      if (!speech) { silent(); return; }
      status('waiting');
      try {
        const accepted = await speech.speak(who.personId, turn.lines, {
          actor, sex: who.sex, age: who.age, child: who.child, toddler: who.toddler, delivery, emotion, readFull: true,
          onStart({ text, duration }) {
            if (!current()) return;
            started = true;
            performance.speak({ ...turn, text: text || turn.text, duration, voiced: true });
            status('speaking');
          },
          onProgress(sample) { if (current()) performance.sync(sample); },
          onEnd() {
            if (!current()) return;
            if (!started) silent();
            else { performance.listen(); status('done'); }
          },
        });
        if (!accepted) silent();
      } catch { silent(); }
    },
  };
}

// The task is to have a second person read the mark, then bring their words
// back. A name or a mark printed on a button is never proof of a handover.
function exchange(journal, who, from) {
  const returning = who.personId === from;
  const row = returning ? journal.returnTo(from) : journal.acknowledge(from, who.personId);
  if (!row) return null;
  const text = returning ? (row.item.thanks || 'You have it exactly. Thank you for bringing word back to me.') : row.item.reply;
  return { text, lines: [text], delivery: 'talk', emotion: returning ? 'smile' : 'concentration',
    gesture: returning ? 'nod' : 'receive', intent: returning ? 'returned' : 'witness', state: row.state, row };
}

export function openEncounter({ doc = document, thing, scene, model, lib, date, hour, fire, where, treks, routine,
  speech, soundOn, enable, rehearsalDate, rehearsalOutput, reducedMotion, onClose, guide, orders, order, note, reachable, onEvent, canFind, find }) {
  sheet(doc);
  const opener = doc.activeElement;
  const actor = thing.actor;
  const journal = journalFor(scene.id);
  const who = speakerContext({ thing, scene: scene.id, model, lib, date, hour, fire, routine,
    destination: destinationFor(treks, scene, where()) });
  const { personId, name } = who;
  const player = turnPlayer(actor, speech, who, reducedMotion, where());
  let current = null, choices = [], young = false, closed = false, audioState = '', sequence = 0;
  const make = (tag, cls, text) => {
    const el = doc.createElement(tag);
    el.className = cls;
    if (text != null) el.textContent = text;
    return el;
  };
  const button = (cls, label, click, icon) => {
    const b = make('button', cls);
    b.type = 'button';
    if (icon) b.innerHTML = iconSvg(icon, 17);
    b.append(make('span', '', label));
    b.addEventListener('click', click);
    return b;
  };
  const card = make('dialog', 'encounter');
  card.setAttribute('aria-labelledby', 'encounter-name');
  const title = make('h2', '', name);
  title.id = 'encounter-name';
  const header = make('header', 'ec-header');
  const line = make('div', 'ec-id');
  const year = scene.id === '1893_downtown' ? 'Downtown · 1893' : scene.id;
  line.append(make('div', 'ec-era', year + '  /  Reconstructed conversation'), title);
  const closeKey = button('ec-close', '×', () => close());
  closeKey.setAttribute('aria-label', 'Leave conversation');
  header.append(line, closeKey);
  const body = make('div', 'ec-body');
  const history = make('details', 'ec-history');
  const earlier = make('summary', '', 'Earlier in this conversation');
  history.append(earlier);
  history.hidden = true;
  const question = make('p', 'ec-you');
  const answer = make('div', 'ec-words');
  answer.setAttribute('role', 'status');
  answer.setAttribute('aria-atomic', 'true');
  answer.tabIndex = -1;
  const notice = make('div', 'ec-notice');
  const options = make('div', 'ec-options');
  const controls = make('div', 'ec-controls');
  const audio = button('ec-audio', '', async () => {
    if (audioState === 'waiting' || audioState === 'speaking') {
      player.stop(); paintSound('done'); return;
    }
    const n = sequence;
    if (!soundOn()) await enable();
    if (closed || sequence !== n || !current) return;
    if (current.rehearsal) rehearse(current.rehearsal,true);
    else void player.play(current, paintSound);
  });
  const more = button('ec-more', 'More requests', () => {
    actions.hidden = !actions.hidden;
    more.setAttribute('aria-expanded', String(!actions.hidden));
    if (!actions.hidden) {
      buildRequests();
      actions.scrollIntoView({ block: 'nearest' });
      actions.querySelector('button')?.focus({ preventScroll: true });
    }
  });
  const actions = make('div', 'ec-actions');
  actions.id = 'encounter-requests';
  actions.hidden = true;
  more.setAttribute('aria-controls', actions.id);
  more.setAttribute('aria-expanded', 'false');
  controls.append(audio, more);
  body.append(history, question, answer, notice, options, controls, actions);
  const form = make('form', 'ec-form');
  const input = make('input', '');
  input.type = 'text';
  input.maxLength = 160;
  input.autocomplete = 'off';
  input.placeholder = 'Ask about life, work or the way…';
  input.setAttribute('aria-label', 'Ask a question');
  const send = make('button', 'ec-send', 'Ask');
  send.type = 'submit';
  form.append(input, send);
  // The ordinary Ask path, including orders and effects, stays local.
  // Show the additional control only on a matching localhost rehearsal.
  let pilot, previous, live;
  const enrollment = new AbortController();
  if (localLab() && !who.child && !who.toddler && !who.fire) {
    loadPilot(scene.id, personId, date, enrollment.signal).then(row => {
      if (!row || closed) return;
      pilot = row;
      live = make('button','ec-send ec-live','Ask live');
      live.type = 'submit';
      live.title = 'Send this question to the voice lab on this computer';
      form.append(live);
    }).catch(()=>{ /* Absence of the optional service leaves Ask intact. */ });
  }
  function rehearse(request,replaying = false) {
    const active = () => !closed && reachable() && (!rehearsalDate || rehearsalDate() === date);
    if (!active()) { close(); return; }
    sequence++;
    void player.rehearse(request, soundOn() ? rehearsalOutput?.() : null, active,
      (turn, topic) => {
        if (!replaying) {
          previous = topic;
          say(turn, request.question);
        }
      }, state => {
        if (state === 'unavailable') {
          notice.hidden = false;
          notice.textContent = 'Local rehearsal unavailable. Use Ask for the scene dialogue.';
          if (!replaying && !input.value) input.value = request.question;
          state = 'done';
        }
        paintSound(state);
      });
  }
  const hide = () => {
    if (doc.hidden && pilot) { player.stop(); paintSound('done'); }
  };
  doc.addEventListener('visibilitychange',hide);
  form.addEventListener('submit', event => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    input.value = '';
    input.blur();
    if (pilot && live && event.submitter === live) {
      rehearse({scene:pilot.scene,id:pilot.id,date:pilot.date,question:text,previous});
    } else ask(text, text);
  });
  card.append(header, body, form);
  card.addEventListener('cancel', e => { e.preventDefault(); close(); });
  card.addEventListener('close', () => close());
  card.addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key === 'Escape') { e.preventDefault(); close(); }
  });
  const leave = () => close();
  doc.defaultView.addEventListener('pagehide', leave);
  doc.body.append(card);
  card.showModal();
  doc.documentElement.setAttribute('data-conversation', '');
  function close() {
    if (closed) return;
    closed = true;
    enrollment.abort();
    doc.removeEventListener('visibilitychange',hide);
    doc.defaultView.removeEventListener('pagehide', leave);
    player.end();
    card.close();
    card.remove();
    doc.documentElement.removeAttribute('data-conversation');
    onClose();
    giveBack(opener, doc);
  }
  function paintSound(state) {
    audioState = state;
    audio.textContent = state === 'waiting' ? 'Preparing voice · Stop' : state === 'speaking' ? 'Stop voice'
      : !soundOn() ? 'Enable sound & listen' : state === 'caption' ? 'Try voice again' : 'Hear again';
  }
  function confirmOrder(a) {
    if (closed || !reachable()) { close(); return; }
    if (!orders().some(option => option.id === a.id)) {
      notice.hidden = false;
      notice.textContent = 'Their plans have changed. Check More requests for what they can do now.';
      return;
    }
    close();
    const result = order(a.id);
    if (result?.ok) onEvent({ scene: scene.id, personId, intent: 'order',
      effects: [{ type: 'order', id: a.id, label: a.label }] });
  }
  function buildRequests() {
    const modes = make('div', 'ec-modes');
    for (const [id, label] of [['talk', 'Greet'], ['whisper', 'Whisper'], ['shout', 'Shout'], ['yell', 'Yell']]) {
      modes.append(button('', label, () => ask(id, label)));
    }
    actions.replaceChildren(make('div', 'ec-kicker', 'Ask them to'), modes);
    if (who.destination && !young) actions.append(button('', 'Show me the way to ' + who.destination.label, () => ask('guide', 'Which way to ' + who.destination.label + '?'), 'walk'));
    if (young) return;
    for (const a of orders()) {
      actions.append(button('', a.label, () => confirmOrder(a), 'errand'));
    }
  }
  function say(turn, asked) {
    if (closed) return;
    sequence++;
    if (current) {
      const past = make('div', 'ec-past');
      if (question.textContent) past.append(make('p', 'ec-you', question.textContent));
      past.append(make('p', '', current.text));
      history.append(past);
      if (history.childElementCount > 13) history.children[1].remove();
      history.hidden = false;
      history.open = false;
    }
    current = turn;
    actions.hidden = true;
    more.setAttribute('aria-expanded', 'false');
    card.dataset.intent = turn.intent;
    card.dataset.delivery = turn.delivery;
    question.textContent = asked;
    question.hidden = !asked;
    answer.replaceChildren(...turn.lines.map(text => make('p', '', text)));
    const row = journal.get(personId);
    notice.replaceChildren();
    const inform = line => notice.append(make('p', '', line));
    if (turn.rehearsal) inform('Local voice rehearsal · ' + turn.basis);
    if (journal.error) inform('This visit only. The saved journal is unavailable.');
    if (turn.intent === 'witness') inform('Mark recognized. Bring word back to ' + turn.row.name + '.');
    else if (turn.intent === 'returned') inform('Errand complete · ' + row.item.label + ' · Log book');
    else if (turn.effects?.some(e => e.type === 'guide') && turn.target) inform(turn.target.trek ? 'Your trek is still guiding you.'
      : turn.guiding ? 'Walking directions are on the map.' : 'A walking route is unavailable here.');
    else if (row?.item && !row.complete) inform(row.item.label + ' · ' + nextStep(row));
    else if (row?.clue && !row.item && !young) inform('Clue in Pack · ' + row.clue.label);
    notice.hidden = !notice.childElementCount;
    options.replaceChildren();
    if (turn.order) options.append(button('ec-exchange', 'Yes · ' + turn.order.label, () => confirmOrder(turn.order), 'errand'));
    if (turn.meet && canFind?.(turn.meet.id)) {
      options.append(button('', 'Find ' + turn.meet.label, () => {
        close();
        find(turn.meet.id);
      }, 'walk'));
    }
    if (!young) {
      for (const source of journal.people().reverse()) {
        if (!source.item || source.complete) continue;
        const own = source.id === personId;
        if (own !== !!source.witness) continue;
        const label = own ? 'Bring back word from ' + source.witness.name : 'Show ' + source.item.label.toLowerCase() + ' from ' + source.name;
        options.append(button('ec-exchange', label, () => {
          if (closed || !reachable()) { close(); return; }
          const result = exchange(journal, who, source.id);
          if (!result) return;
          note(result, who);
          say(result, label);
        }, 'keep'));
      }
    }
    for (const c of choices) {
      const b = button('', c.label, () => ask(c.id, c.label));
      b.dataset.choice = c.id;
      options.append(b);
    }
    body.scrollTop = 0;
    answer.focus({ preventScroll: true });
    if (!turn.rehearsal) void player.play(turn, paintSound);
    const item = turn.row?.item?.id ?? row?.item?.id ?? null;
    const effects = turn.effects ?? (turn.row ? [{ type: turn.intent, id: item,
      from: turn.row.id, by: turn.row.witness.id }] : []);
    onEvent({ scene: scene.id, personId, intent: turn.intent, effects, item });
  }
  function ask(input, asked = '') {
    if (closed || !reachable()) { close(); return; }
    who.here = where();
    who.destination = destinationFor(treks, scene, who.here);
    who.places = treks?.state ? [] : (scene.anchors ?? [])
      .filter(a => scene.roam_starts?.ids?.includes(a.id))
      .map(a => ({ id: a.id, label: a.short || a.label, e: a.local_e, n: a.local_n }));
    who.orders = orders().map(({ id, label }) => ({ id, label }));
    who.errand = journal.get(personId);
    const turn = dialogueTurn(who, who.errand?.state, input);
    choices = turn.choices;
    young = turn.young;
    journal.record(who, turn);
    note(turn, who);
    if (turn.effects.some(e => e.type === 'guide') && turn.target && !turn.target.trek) turn.guiding = guide(turn.target);
    say(turn, asked);
  }
  try { ask('greet'); } catch (error) { close(); throw error; }
  return { actor, personId, close, get open() { return !closed; }, get turn() { return current; } };
}
