// SPDX-License-Identifier: GPL-3.0-or-later
// Shared by Talk and the Pack. Visiting a speaker only opens a conversation.
// The player still decides whether to share the object or report the answer.
import { contactsFor, errandStage } from './encounter-journal.js';

function node(doc, tag, cls, text) {
  const el = doc.createElement(tag);
  el.className = cls;
  if (text != null) el.textContent = text;
  return el;
}

export function progressLine(doc, row) {
  const { step, title } = errandStage(row);
  const line = node(doc, 'div', 'ev-progress');
  const ticks = node(doc, 'span', 'ev-ticks');
  ticks.setAttribute('aria-hidden', 'true');
  for (let i = 1; i <= 4; i++) ticks.append(node(doc, 'i', i <= step ? 'ev-on' : ''));
  line.append(ticks, node(doc, 'span', '', title));
  return line;
}

export function visitPicker(doc, { row, scene, visits, except, leave, find, chooseWitness = false }) {
  const looking = row?.item && !row.witness;
  if (!row?.clue || row.complete || !visits || (!looking && row.id === except)) return null;
  const frame = node(doc, 'div', 'ev-visit');
  const list = node(doc, 'div', 'ev-people');
  const feedback = node(doc, 'div', 'ev-feedback');
  feedback.setAttribute('role', 'status');
  const control = (label, fn) => {
    const key = node(doc, 'button', 'ev-key', label);
    key.type = 'button';
    key.addEventListener('click', fn);
    return key;
  };
  const visit = id => {
    if (visits.meet(scene, id, row.id, leave)) return;
    if (!looking) {
      if (!find?.(id)) feedback.textContent = row.name + ' is out of reach. Try where you met them.';
      return;
    }
    void refresh('They’ve moved on. Check who’s nearby now.');
  };
  let revision = 0;
  async function refresh(message = '') {
    const request = ++revision;
    list.replaceChildren();
    feedback.textContent = 'Checking who’s nearby…';
    let people;
    try { people = await visits.list(scene, row, except); }
    catch {
      if (request === revision) feedback.textContent = 'Couldn’t check who’s nearby. Try Talk in Nearby.';
      return;
    }
    if (request !== revision || list.hidden) return;
    feedback.textContent = message;
    const contacts = contactsFor(row, people, except);
    for (const person of contacts) {
      const b = control(person.name, () => visit(person.id));
      b.dataset.speaker = person.id;
      b.append(node(doc, 'span', 'ev-distance', Math.max(1, Math.round(person.metres)) + ' m'));
      list.append(b);
    }
    if (!contacts.length && !message) feedback.textContent = 'Walk closer to another person, then choose Talk in Nearby.';
    frame.scrollIntoView?.({ block: 'nearest' });
  }
  if (looking) {
    list.hidden = !chooseWitness;
    const choose = control('Choose a witness nearby', () => {
      list.hidden = !list.hidden;
      choose.setAttribute('aria-expanded', String(!list.hidden));
      if (list.hidden) { revision++; feedback.textContent = ''; list.replaceChildren(); }
      else void refresh();
    });
    choose.setAttribute('aria-expanded', String(chooseWitness));
    frame.append(choose, list);
    if (chooseWitness) void refresh();
  } else {
    const key = control('Return to ' + row.name, () => visit(row.id));
    key.dataset.speaker = row.id;
    frame.append(key);
  }
  frame.append(feedback);
  return frame;
}
