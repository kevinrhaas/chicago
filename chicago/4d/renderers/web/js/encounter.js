// SPDX-License-Identifier: GPL-3.0-or-later
// One visit, one speaker. Only loaded after choosing Talk. The game owns sound,
// person records, day schedules and navigation. The journal owns durable effects.
import { dialogueTurn, isYoungSpeaker } from './encounter-dialogue.js';
import { beginPerformance } from './human-performance.js';
import { journalFor, nextStep, destinationFor, exchangesFor } from './encounter-journal.js';
import { progressLine, visitPicker } from './encounter-visits.js';
import { freeChat } from './encounter-free-chat.js';
import { voiceSettings } from './encounter-voice-settings.js';
import { checkSavedVoices, naturalVoiceEnabled, clearNaturalReplay } from './encounter-reader.js';
import { microphone } from './encounter-mic.js';
import { encounterRequest, safeTalkInput } from './encounter-requests.js';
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

// Check candidates in distance order. The costume alone is ambiguous. In
// particular, a four-year-old teller and a broad census band can share a rig.
export async function nearbyWitnesses({ scene, contacts, lib, date, fire, loadModel, row, except }) {
  const journal = journalFor(scene);
  const found = [];
  for (const contact of [...contacts].sort((a, b) => a.metres - b.metres)) {
    const { id, name, metres, actor } = contact;
    if (id === row.id || id === except || found.some(p => p.id === id)) continue;
    const info = { thing: { personId: id, name, actor }, scene, lib, date, fire };
    const errand = journal.get(id);
    const initial = { ...speakerContext(info), errand };
    // Resolve a child's age band and take the same fallback as Talk if
    // the tales are unavailable. Adults with a teller need no extra fetch.
    if (!lib || initial.child || isYoungSpeaker(initial)) {
      const model = await loadModel(id);
      if (isYoungSpeaker({ ...speakerContext({ ...info, model }), errand })) continue;
    }
    found.push({ id, name, metres });
    if (found.length === 5) break;
  }
  return found;
}

// Keep the choice while the scene is loaded, even if the crowd layer
// replaces the drawn actor. Never retain an actor or a conversation here.
const performers = new WeakMap();
function recordingFor(speech, personId) {
  if (!speech) return {};
  if (!performers.has(speech)) performers.set(speech, new Map());
  const cast = performers.get(speech);
  if (!cast.has(personId)) cast.set(personId, {});
  return cast.get(personId);
}

// The mouth driver for a spoken line is the audio clock. A silent reading has
// its own score. Neither a late clip nor a cancellation may restart an old reply.
export function turnPlayer(actor, speech, who, reducedMotion, visitor, meter, display = {}) {
  const performance = beginPerformance(actor, { reducedMotion, visitor });
  let version = 0, streamed = null;
  const recording = display.recording ?? {};
  function stop() {
    version++;
    streamed?.abort(); streamed = null;
    speech?.stop();
    performance.listen();
  }
  return {
    stop,
    attend: performance.attend,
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
            present(turn,packet.topics?.at(-1) ?? packet.topic);
          },
          onStart({text,duration,audioTime,emotion}) {
            if (!valid()) { controller.abort(); return; }
            performance.speak({...turn,text,duration,audioTime,emotion});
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
    async play(turn, status, switchTo) {
      stop();
      display.alternative?.(null);
      // An interrupted or failed switch must leave the previous choice intact.
      const visit = switchTo ? { source: switchTo } : recording;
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
        if (naturalVoiceEnabled()) {
          speech.primeReply?.();
          await checkSavedVoices();
          if (!current()) return;
        }
        const opening = turn.intent === 'greet' && turn.state?.visits > 0 && !turn.state.clue && !turn.state.collected
          && !who.fire && !turn.young && !who.errand?.complete && !who.errand?.witness;
        const accepted = await speech.speak(who.personId, turn.lines, {
          visit, opening,
          onAlternative(source) { if (current()) display.alternative?.(source); },
          actor, sex: who.sex, age: who.age, child: who.child, toddler: who.toddler, delivery, emotion, readFull: true, conversation: true,
          onStart({ text, duration, source }) {
            if (!current()) return;
            started = true;
            if (switchTo && source !== 'synthesis') Object.assign(recording, visit);
            if (opening && source === 'recording' && text && text !== turn.text) {
              turn.text = text;
              turn.lines = [text];
              display.greeting?.(text);
            }
            performance.speak({ ...turn, text: text || turn.text, duration, voiced: true });
            status('speaking');
          },
          onProgress(sample) {
            if (!current()) return;
            performance.sync(sample);
            if (!reducedMotion) meter?.(sample.level);
          },
          onEnd({ reason } = {}) {
            if (!current()) return;
            if (!started) silent();
            else { performance.listen(); status(reason && reason !== 'ended' ? 'caption' : 'done'); }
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

export function openEncounter({ doc = document, thing, scene, model, lib, date, hour, fire, where, treks, routine, streetVisits, preferred,
  speech, soundOn, enable, volume, rehearsalDate, rehearsalOutput, reducedMotion, onClose, guide, orders, order, note, reachable, onEvent, canFind, find }) {
  sheet(doc);
  const opener = doc.activeElement;
  const actor = thing.actor;
  const journal = journalFor(scene.id);
  const who = speakerContext({ thing, scene: scene.id, model, lib, date, hour, fire, routine,
    destination: destinationFor(treks, scene, where()) });
  const { personId, name } = who;
  let current = null, choices = [], young = false, closed = false, audioState = '', sequence = 0;
  let proposal = null;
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
  // Mark the actual speaker when the camera looks over another person's
  // shoulder. Use the sound envelope, so a pause also quiets the meter.
  const marker = make('div', 'ec-speaker');
  marker.setAttribute('aria-hidden', 'true');
  marker.hidden = true;
  const bars = make('span', 'ec-signal');
  bars.append(...Array.from({ length: 5 }, () => make('i', '')));
  marker.append(bars, make('span', 'ec-speaker-name', name));
  let amplitude = 0;
  function meter(level) {
    const value = Number.isFinite(level) ? Math.round(Math.max(0, Math.min(1, level)) * 8) : 0;
    if (value === amplitude) return;
    amplitude = value;
    bars.style.transform = 'scaleY(' + (.24 + value * .095) + ')';
  }
  const alternate = button('ec-alternate', '', () => {
    if (closed || !current || !reachable() || !soundOn() || naturalVoiceEnabled()) return;
    audio.focus({ preventScroll: true });
    chat.stop();
    void player.play(current, paintSound, alternate.dataset.source);
  });
  alternate.hidden = true;
  const player = turnPlayer(actor, speech, who, reducedMotion, where(), meter, {
    recording: recordingFor(speech, personId),
    greeting(text) { answer.replaceChildren(make('p', '', text)); },
    alternative(source) {
      alternate.hidden = !source;
      if (!source) return;
      alternate.dataset.source = source;
      alternate.textContent = source === 'original' ? 'Switch to original voice' : 'Original unavailable · Switch to game recording';
    },
  });
  card.setAttribute('aria-labelledby', 'encounter-name');
  const title = make('h2', '', name);
  title.id = 'encounter-name';
  const header = make('header', 'ec-header');
  const line = make('div', 'ec-id');
  const year = ({ '1893_downtown': 'Downtown · 1893', '1893_englewood': 'Englewood · 1893', '1893_ashland': 'Ashland Boulevard · 1893', '1893_stock_yards': 'Union Stock Yards · 1893' })[scene.id] ?? scene.id;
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
      chat.stop(); player.stop(); paintSound('done'); return;
    }
    if (audioState === 'caption' && soundOn() && !current?.rehearsal) {
      voices.open();
      return;
    }
    voices.reset();
    const n = sequence;
    if (!soundOn()) await enable();
    if (closed || sequence !== n || !current) return;
    if (current.rehearsal) rehearse(current.rehearsal,true);
    else if (current.intent === 'improv') chat.replay(current);
    else if (!chat.busy) void player.play(current, paintSound);
    else paintSound('done');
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
  body.append(history, question, answer, alternate, notice, options, actions);
  const form = make('form', 'ec-form');
  const input = make('input', '');
  input.type = 'text';
  input.maxLength = 160;
  input.autocomplete = 'off';
  input.placeholder = 'Ask a question…';
  input.setAttribute('aria-label', 'Ask a question');
  const send = make('button', 'ec-send', 'Ask');
  send.type = 'submit';
  form.append(input, send);
  const chat = freeChat({ make, button, body, controls, more, input, send, who, actor, where,
    player, soundOn, volume, speech, reducedMotion, meter, paintSound, reachable, show: say,
    voiceOffer: () => naturalVoiceEnabled() ? null : button('ec-add-voice', 'Add natural voices for replies', () => voices.open()),
    extend: text => answer.append(make('p', '', text)), scripted: written });
  const mic = microphone({ make, button, form, input, reachable, reducedMotion, submit: request,
    soundOn, enable, attend: player.attend,
    fold() {
      actions.hidden = true;
      more.setAttribute('aria-expanded', 'false');
      body.scrollTop = 0;
    },
    interrupt() {
      sequence++;
      chat.stop();
      player.stop();
      paintSound('done');
    },
  });
  const voices = voiceSettings({ make, button, body, answer, audio, reachable,
    interrupt() {
      sequence++;
      actions.hidden = true;
      more.setAttribute('aria-expanded', 'false');
      mic.cancel();
      chat.stop();
      player.stop();
      // Dismissing the offer must leave an unvoiced answer actionable.
      if (audioState !== 'caption') paintSound('done');
    },
    replay() {
      if (closed || !reachable() || doc.hidden) return;
      paintSound('done');
      audio.click();
    },
  });
  // A new gesture owns the floor. Do not let a late recognition result
  // interrupt a chosen line, change of speaker or newly typed question.
  card.addEventListener('click', event => {
    if (!event.target.closest?.('.ec-voice-setup')) voices.reset();
    if (!mic.key.contains(event.target) && !mic.panel.contains(event.target)) mic.cancel();
  }, true);
  input.addEventListener('input', mic.cancel);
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
    chat.stop();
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
    if (doc.hidden) mic.cancel();
    if (doc.hidden && pilot) { chat.stop(); player.stop(); paintSound('done'); }
  };
  doc.addEventListener('visibilitychange',hide);
  doc.defaultView.addEventListener('blur', mic.blur);
  form.addEventListener('submit', event => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text || closed) return;
    if (!reachable()) { close(); return; }
    mic.cancel();
    input.value = '';
    input.blur();
    if (pilot && live && event.submitter === live) {
      rehearse({scene:pilot.scene,id:pilot.id,date:pilot.date,question:text,previous});
    } else request(text);
  });
  card.append(header, body, controls, mic.panel, form);
  card.addEventListener('cancel', e => { e.preventDefault(); close(); });
  card.addEventListener('close', () => close());
  card.addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key === 'Escape') { e.preventDefault(); close(); }
  });
  const leave = () => close();
  doc.defaultView.addEventListener('pagehide', leave);
  doc.body.append(card, marker);
  card.showModal();
  doc.documentElement.setAttribute('data-conversation', '');
  function close() {
    if (closed) return;
    closed = true;
    enrollment.abort();
    doc.removeEventListener('visibilitychange',hide);
    doc.defaultView.removeEventListener('blur', mic.blur);
    doc.defaultView.removeEventListener('pagehide', leave);
    voices.close();
    mic.close();
    chat.close();
    player.end();
    clearNaturalReplay();
    marker.remove();
    card.close();
    card.remove();
    doc.documentElement.removeAttribute('data-conversation');
    onClose();
    giveBack(opener, doc);
  }
  function paintSound(state) {
    audioState = state;
    mic.voice(state);
    if (state !== 'speaking') meter(0);
    marker.classList.toggle('ec-voiced', state === 'speaking');
    audio.textContent = state === 'waiting' ? 'Preparing voice · Stop' : state === 'speaking' ? 'Stop voice'
      : !soundOn() ? 'Enable sound & listen' : state === 'caption'
        ? (naturalVoiceEnabled() || current?.rehearsal ? 'Try voice again' : 'Get natural voices') : 'Hear again';
  }
  function confirmOrder(a) {
    if (closed || !reachable()) { close(); return; }
    if (!orders().some(option => option.id === a.id && option.label === a.label)) {
      mic.cancel();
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
    voices.settings(actions);
    chat.settings(actions);
    mic.settings(actions);
    if (who.destination && !young) actions.append(button('', 'Show me the way to ' + who.destination.label, () => ask('guide', 'Which way to ' + who.destination.label + '?'), 'walk'));
    if (young) return;
    for (const a of orders()) {
      actions.append(button('', a.label, () => confirmOrder(a), 'errand'));
    }
  }
  function say(turn, asked) {
    if (closed) return;
    voices.reset();
    if (turn.intent !== 'improv' && !turn.rehearsal) chat.scripted();
    chat.setYoung(young);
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
    alternate.hidden = true;
    proposal = turn.order;
    actions.hidden = true;
    more.setAttribute('aria-expanded', 'false');
    card.dataset.intent = turn.intent;
    card.dataset.delivery = turn.delivery;
    question.textContent = asked;
    if (turn.intent === 'improv') question.prepend(make('span', 'ec-kicker', 'AI dialogue · '));
    question.hidden = !asked;
    answer.replaceChildren(...turn.lines.map(text => make('p', '', text)));
    const row = journal.get(personId);
    notice.replaceChildren();
    // Keep the return link on repeated readings, without replaying the
    // exchange or copying an item into the current speaker's record.
    if (turn.intent === 'reading') turn.readingFrom = who.previous?.row?.id;
    if (turn.intent === 'repeat' && turn.state.last === 'reading') turn.readingFrom = who.previous?.readingFrom;
    const inspected = turn.readingFrom && journal.get(turn.readingFrom);
    const report = inspected?.witness?.id === personId && !inspected.complete ? inspected : null;
    const errand = turn.row ?? report ?? (row?.complete ? null : row);
    const hasLead = !young && errand?.clue;
    if (hasLead) notice.append(progressLine(doc, errand));
    const inform = line => notice.append(make('p', '', line));
    if (turn.rehearsal) inform('Local voice rehearsal · ' + turn.basis);
    if (turn.reason) inform(turn.reason);
    if (turn.order) inform('Choose Yes or say “Yes, start now” to confirm.');
    if (journal.error) inform('This visit only. The saved journal is unavailable.');
    if (turn.intent === 'witness' || report) inform(errand.item.label + ' · Bring word back to ' + errand.name);
    else if (turn.intent === 'returned') inform(row.item.label + ' · Log book');
    else if (turn.effects?.some(e => e.type === 'guide') && turn.target) inform(turn.target.trek ? 'Your trek is still guiding you.'
      : turn.guiding ? 'Walking directions are on the map.' : 'A walking route is unavailable here.');
    else if (row?.item && !row.complete) inform(row.witness ? nextStep(row) : row.item.label + ' · Show it to someone, then bring word back.');
    else if (row?.clue && !row.item && !young) inform('Clue in Pack · ' + row.clue.label);
    if (hasLead && errand.item) {
      const visit = visitPicker(doc, { scene: scene.id, row: errand, visits: streetVisits, except: personId,
        chooseWitness: turn.chooseWitness, leave: close, find: id => {
          if (!canFind?.(id) || !find) return false;
          close();
          find(id);
          return true;
        } });
      if (visit) notice.append(visit);
    }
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
      const available = exchangesFor(journal.people(), personId, preferred);
      const others = make('details', 'ec-others');
      if (available.length > 2) others.append(make('summary', '', 'Other objects in your pack (' + (available.length - 2) + ')'));
      for (const [index, source] of available.entries()) {
        const own = source.id === personId;
        const label = own ? 'Bring back word from ' + source.witness.name : 'Show ' + source.item.label.toLowerCase() + ' from ' + source.name;
        const key = button('ec-exchange', label, () => handOver(source.id, label), 'keep');
        (index < 2 ? options : others).append(key);
      }
      if (available.length > 2) options.append(others);
    }
    for (const c of choices) {
      const b = button('', c.label, () => ask(c.id, c.label));
      b.dataset.choice = c.id;
      options.append(b);
    }
    body.scrollTop = 0;
    answer.focus({ preventScroll: true });
    if (turn.intent === 'improv') return;
    if (!turn.rehearsal) void player.play(turn, paintSound);
    const item = turn.row?.item?.id ?? row?.item?.id ?? null;
    const effects = turn.effects ?? (turn.row ? [{ type: turn.intent, id: item,
      from: turn.row.id, by: turn.row.witness.id }] : []);
    onEvent({ scene: scene.id, personId, intent: turn.intent, effects, item });
  }
  function context() {
    who.here = where();
    who.destination = destinationFor(treks, scene, who.here);
    who.places = treks?.state ? [] : (scene.anchors ?? [])
      .filter(a => scene.roam_starts?.ids?.includes(a.id))
      .map(a => ({ id: a.id, label: a.short || a.label, e: a.local_e, n: a.local_n }));
    who.orders = orders().map(({ id, label }) => ({ id, label }));
    who.errand = journal.get(personId);
    who.inspected = journal.people().filter(row => row.witness?.id === personId);
    who.previous = current?.intent === 'improv' || current?.rehearsal ? null : current;
  }
  function decline(asked, reason) {
    const text = 'I’m afraid I can’t do that just now.';
    say({ text, lines: [text], intent: 'decline', delivery: 'talk', emotion: 'concentration',
      gesture: 'refuse', effects: [], reason }, asked);
  }
  function handOver(id, asked) {
    if (closed || !reachable()) { close(); return; }
    const eligible = !young && exchangesFor(journal.people(), personId, preferred).some(r => r.id === id);
    const result = eligible && exchange(journal, who, id);
    if (!result) return decline(asked, 'This exchange has changed. Check your Pack for the next step.');
    note(result, who);
    say(result, asked);
  }
  function written(text) {
    if (closed || !reachable()) { close(); return; }
    context();
    ask(safeTalkInput(text, who), text);
  }
  function request(text) {
    if (closed || !reachable()) { close(); return; }
    // Only the immediately preceding, explicit proposal can be confirmed.
    // A generic “yes”, a generated reply and a stale job are not authority.
    const pending = proposal;
    proposal = null;
    if (pending && /^yes[, ]+start now[.!]?$/i.test(text)) return confirmOrder(pending);
    context();
    const match = encounterRequest(text, who, exchangesFor(journal.people(), personId, preferred));
    if (match?.kind === 'ask') return ask(match.input, text);
    if (match?.kind === 'exchange') return handOver(match.id, text);
    if (match?.kind === 'witness') return ask('purpose', text, true);
    if (match?.kind === 'blocked') return decline(text, match.reason);
    if (!chat.submit(text)) written(text);
  }
  function ask(input, asked = '', chooseWitness = false) {
    if (closed || !reachable()) { close(); return; }
    context();
    const turn = dialogueTurn(who, who.errand?.state, input);
    if (chooseWitness) turn.chooseWitness = true;
    choices = turn.choices;
    young = turn.young;
    journal.record(who, turn);
    note(turn, who);
    if (turn.effects.some(e => e.type === 'guide') && turn.target && !turn.target.trek) turn.guiding = guide(turn.target);
    say(turn, asked);
  }
  try { ask('greet'); } catch (error) { close(); throw error; }
  let lastX, lastY;
  function pin(x, y) {
    const visible = x > 0 && x < 1 && y * innerHeight > 30 && y < 1;
    if (marker.hidden === visible) marker.hidden = !visible;
    if (!visible) return;
    const pad = Math.min(115, innerWidth * .31);
    const left = Math.round(Math.max(pad, Math.min(innerWidth - pad, innerWidth * x)));
    const top = Math.round(innerHeight * y);
    if (left === lastX && top === lastY) return;
    marker.style.transform = 'translate(' + left + 'px,' + top + 'px) translate(-50%, -100%)';
    lastX = left;
    lastY = top;
  }
  return { actor, personId, close, pin, get open() { return !closed; }, get turn() { return current; } };
}
