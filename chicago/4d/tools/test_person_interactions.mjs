// T-3543: walking targets remain selectable, explicit picks persist, and menus release attention.
import assert from 'node:assert/strict';
import { createInteractions, createInteractKey, PERSON_GRACE_S, SELECT_NEAR_M, SELECT_AWAY_S } from '../renderers/web/js/interact.js';

const doc = { createElement(tag) {
  return { tag, children: [], dataset: {}, attrs: {}, listeners: {}, hidden: false,
    append(...nodes) { this.children.push(...nodes); }, appendChild(node) { this.children.push(node); },
    replaceChildren(...nodes) { this.children = nodes; }, setAttribute(k, v) { this.attrs[k] = v; },
    addEventListener(k, fn) { this.listeners[k] = fn; }, removeEventListener() {}, focus() {} };
} };
let clock = 0, flying = false, enabled = true, held = 0, released = 0;
const acted = [], ix = createInteractions(), keys = doc.createElement('window');
const keyEl = doc.createElement('button'), moreEl = doc.createElement('div');
const person = (id, e) => ix.add({ id, name: id, kind: 'person', states: ['out'], state: 'out', at: [e, 0], reach: 2.5,
  actions: { out: [
    { id: 'greet', label: 'Greet', icon: '👋', steps: [], refuse: () => { acted.push([id, 'greet']); } },
    { id: 'go_home', label: 'Go home', steps: [] },
    { id: 'work', label: 'Tend garden', icon: '❧', steps: [], refuse: () => { acted.push([id, 'work']); } },
    { id: 'go_inside', label: 'Go inside', steps: [] },
  ] } });
const a = person('John', 1), b = person('Passerby', 50);
const key = createInteractKey({ interactions: ix, keyEl, moreEl, doc, keys, now: () => clock,
  where: () => ({ e: 0, n: 0, flying }), enabled: () => enabled,
  onExpand: () => { held++; return () => { released++; }; } });
const press = code => keys.listeners.keydown({ code, preventDefault() {} });
assert.equal(key.refresh(), a);
a.at = [4, 0]; clock = PERSON_GRACE_S - .1;
assert.equal(key.refresh(), a, 'a person walking out of arm’s reach keeps the key long enough to open it');
press('KeyR'); assert.equal(held, 1);
clock = 50; a.at = [20, 0]; b.at = [1, 0];
assert.equal(key.refresh(), a, 'an open list stays on its person despite a nearer passerby');
assert.deepEqual(key.choices, ['greet', 'work', 'go_inside', 'go_home']);
const buttons = moreEl.children.filter(n => n.tag === 'button');
assert.equal(moreEl.children[0].children[0].textContent, 'John', 'the retained target is named');
assert(buttons.every(n => n.children[0].innerHTML.startsWith('<svg') && !/👋|❧/.test(n.children[0].innerHTML)), 'actions draw line icons, not emoji');
assert.equal(buttons.at(-2).dataset.tone, 'return'); assert.equal(buttons.at(-1).dataset.tone, 'return');
assert(buttons.at(-2).className.includes('ik-return-first'), 'indoor destinations form the final group');
buttons[1].listeners.click({ preventDefault() {} });
assert.deepEqual(acted, [['John', 'work']], 'a moving target cannot change under the selected action');
assert.equal(released, 1); assert(moreEl.hidden);
assert(key.select('John')); a.at = [5, 0]; clock = 1000;
assert.equal(key.refresh(), a, 'a deliberate pick persists a few steps past arm’s reach and the grace period');
a.at = [SELECT_NEAR_M + 1, 0]; clock = 1001;
assert.equal(key.refresh(), b, 'Kevin 2026-12-07: walking away lets a pick go'); a.at = [5, 0];
assert(key.select('John'));
press('KeyR'); press('Escape');
assert.equal(released, 2); assert.equal(key.refresh(), b, 'Escape dismisses the selected person');
assert(key.select('John')); press('KeyR'); a.at = null;
assert.equal(key.refresh(), b, 'going indoors releases a pinned target'); assert.equal(released, 3);
a.at = [1, 0]; key.select('John'); press('KeyR'); ix.remove('John');
assert.equal(key.refresh(), b); assert.equal(released, 4, 'retired figures release attention');
key.select('Passerby'); press('KeyR');
moreEl.children[0].children[1].listeners.click({ preventDefault() {} });
assert.equal(released, 5); assert(moreEl.hidden, 'the visible close control dismisses the list');
key.select('Passerby'); flying = true; assert.equal(key.refresh(), null);
flying = false; key.select('Passerby'); enabled = false; assert.equal(key.refresh(), null);
enabled = true; b.at = [100, 0];
const gate = ix.add({ id: 'gate', kind: 'gate', name: 'Gate', states: ['shut'], state: 'shut', at: [1, 0], reach: 2,
  actions: { shut: [{ id: 'open', label: 'Open', steps: [] }] } });
assert.equal(key.refresh(), gate); gate.at = [3, 0];
assert.equal(key.refresh(), null, 'fixed objects retain their ordinary reach requirement');
key.dispose(); assert.equal(released, held, 'every menu attention hold was released exactly once');
// Kevin 2026-12-07: the Nearby key (onChoose). One thing with one thing to do: the key says it
// and does it. Several: "Interact", opening the menu once. A pick: their name, their own page,
// and it lets go on walking away or looking away.
{
  const ix2 = createInteractions(), keys2 = doc.createElement('window');
  const parent = doc.createElement('div'); parent.insertBefore = (n) => parent.children.push(n);
  const key2El = doc.createElement('button'); key2El.parentNode = parent; key2El.toggleAttribute = (k, on) => { key2El.attrs[k] = on; };
  let here = { e: 0, n: 0, bearing: 0, flying: false }, extra = 0, chosen = [], t2 = 0, up = false;
  const k2 = createInteractKey({ interactions: ix2, keyEl: key2El, doc, keys: keys2, now: () => t2, where: () => here,
    onChoose: (picked) => { chosen.push(picked?.id ?? 'menu'); return true; }, others: () => extra, menuUp: () => up });
  const r2 = (code = 'KeyR') => keys2.listeners.keydown({ code, preventDefault() {} });
  const opened = [];
  const gate2 = ix2.add({ id: 'gate', kind: 'gate', name: 'Gate', states: ['shut', 'open'], state: 'shut', at: [0, 1], reach: 3,
    actions: { shut: [{ id: 'open', label: 'Open gate', to: 'open', steps: [], refuse: () => { opened.push('gate'); } }], open: [{ id: 'close', label: 'Close gate', to: 'shut', steps: [] }] } });
  // Kevin 2026-12-07 (second look): the same every time. One thing with one action is still
  // "Interact", and R opens the list, where its row is the action ("Open gate").
  assert.equal(k2.refresh(), null); assert.equal(key2El.textContent, 'Interact', 'one thing, one action: still Interact');
  r2(); assert.deepEqual(chosen, ['menu'], 'and R opens the list, it does not act'); assert.equal(gate2.state, 'shut');
  assert.equal(k2.lead, gate2, 'the gate is still the lead the use outline marks');
  chosen = [];
  // A step under way that waits on the visitor is not a choice: the key says its prompt, R lets it go.
  const latch = ix2.add({ id: 'latch', kind: 'gate', name: 'Wicket', states: ['shut', 'open'], state: 'shut', at: [0, 1.5], reach: 3,
    actions: { shut: [{ id: 'open', label: 'Open wicket', to: 'open', steps: [{ label: 'Unlatching', prompt: 'Lift the latch', seconds: 0 }] }], open: [] } });
  ix2.act(latch.id);
  assert.equal(k2.refresh(), latch); assert.equal(key2El.textContent, 'Lift the latch', 'a waiting step: the key says its prompt');
  r2(); assert.deepEqual(chosen, [], 'and R lets it go, no list'); assert.equal(latch.running?.waiting ?? false, false);
  ix2.remove('latch');
  extra = 1; assert.equal(k2.refresh(), null);
  assert.equal(key2El.textContent, 'Interact', 'one more person about: the key is Interact');
  r2(); assert.deepEqual(chosen, ['menu'], 'and R opens the menu once'); extra = 0;
  const horse = ix2.add({ id: 'horse', kind: 'horse', name: 'Saddle horse', states: ['idle'], state: 'idle', at: [1, 0], reach: 3,
    actions: { idle: [{ id: 'mount', label: 'Mount', steps: [] }] } });
  assert.equal(k2.refresh(), null); assert.equal(key2El.textContent, 'Interact', 'two things in reach: Interact');
  assert(k2.lead === gate2 || k2.lead === horse, 'with several, the nearest ahead is still the lead the use outline marks');
  ix2.remove('horse'); ix2.remove('gate'); void horse;
  const sam = ix2.add({ id: 'Sam', name: 'Sam Smith', kind: 'person', states: ['out'], state: 'out', at: [0, 2], reach: 2.5,
    actions: { out: [{ id: 'greet', label: 'Greet', steps: [] }, { id: 'tale', label: 'Tell me a story', steps: [] }] } });
  assert.equal(k2.refresh(), null); assert.equal(key2El.textContent, 'Interact', 'a person with several actions: Interact, the menu');
  assert(k2.select('Sam')); assert.equal(key2El.textContent, 'Sam Smith', 'a pick names the person');
  const clear = parent.children.find((n) => n.id === 'btn-interact-clear');
  assert(clear && !clear.hidden, 'a pick shows the Let go key');
  chosen = []; r2(); assert.deepEqual(chosen, ['Sam'], 'R on a pick opens their own page');
  clear.listeners.click({ preventDefault() {} });
  assert.equal(k2.selected, null); assert(clear.hidden, 'Let go puts the pick down');
  assert(k2.select('Sam')); r2('Escape'); assert.equal(k2.selected, null, 'Escape puts the pick down');
  assert(k2.select('Sam')); here = { ...here, bearing: 180 }; t2 = 10; k2.refresh();
  assert.equal(k2.selected, sam, 'a glance away keeps the pick a moment');
  t2 = 10 + SELECT_AWAY_S + 0.1; k2.refresh(); assert.equal(k2.selected, null, 'looking away lets the pick go');
  // Kevin 2026-12-09: a turn the app makes to face a Nearby choice is not a look away.
  here = { ...here, bearing: 0 }; t2 = 20; assert(k2.select('Sam')); k2.holdLook(0.5);
  here = { ...here, bearing: 180 }; t2 = 20.4; k2.refresh(); assert.equal(k2.selected, sam, 'held through the turn');
  t2 = 20.6; k2.refresh(); assert.equal(k2.selected, sam, 'the look-away clock starts after the turn');
  t2 = 20.6 + SELECT_AWAY_S + 0.1; k2.refresh(); assert.equal(k2.selected, null, 'then looking away lets the pick go as before');
  here = { ...here, bearing: 0 }; assert(k2.select('Sam')); sam.at = [0, SELECT_NEAR_M + 0.5]; k2.refresh();
  assert.equal(k2.selected, null, 'walking away lets the pick go');
  k2.dispose();
}
console.log('person interactions: walking grace, pinned selection, stable actions, dismissal, SVG icons and destination order pass');
