#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
import assert from 'node:assert/strict';
import { voiceSettings } from '../renderers/web/js/encounter-voice-settings.js';
import { naturalVoiceEnabled, useNaturalVoice } from '../renderers/web/js/encounter-reader.js';
import { speechPieces } from '../renderers/web/js/encounter-voices.js';

const data = new Map();
globalThis.localStorage = { getItem: k => data.get(k), setItem: (k, v) => data.set(k, v), removeItem: k => data.delete(k) };
const nodes = {};
function make(tag, cls, textContent) {
  const node = {
    textContent, children: [], setAttribute() {}, focus() {}, insertBefore(n) { this.children.unshift(n); },
    replaceChildren(...args) { this.children = args; }, append(...args) { this.children.push(...args); },
    get firstElementChild() { return this.children[0]; },
  };
  if (cls) nodes[cls] = node;
  return node;
}
const button = (cls, text, click) => Object.assign(make('button', cls, text), { click });
let mode = 'download', hold, available = true, replayed = 0;
const prepares = [], removed = [];
const engine = {
  downloadMB: 120,
  async neuralOption() { return mode; },
  async hasNeuralFiles() { return mode === 'cached' || mode === 'ready'; },
  async prepareNeural({ signal, allowDownload, status }) {
    prepares.push({ signal, allowDownload });
    status('Reading…');
    if (hold) await hold;
    if (mode === 'error') throw Error('test');
  },
  async releaseNeural(clear) { removed.push(clear); },
};
const view = () => voiceSettings({ make, button, body: make(), answer: make(), audio: make(),
  reachable: () => available, interrupt() {}, replay() { replayed++; }, load: async () => engine });
const tick = () => new Promise(resolve => setImmediate(resolve));
let control = view();
const target = make();
control.settings(target);
await nodes['ec-voices'].click();
assert.equal(prepares.length, 0);
assert.match(nodes['ec-get-voice'].textContent, /120 MB/);
const actions = nodes['ec-setup'];
let resume;
hold = new Promise(resolve => { resume = resolve; });
const late = nodes['ec-get-voice'].click();
actions.firstElementChild.click();
assert(prepares[0].signal.aborted);
resume();
await late;
assert(!naturalVoiceEnabled());
assert.equal(replayed, 0);
hold = null;
await control.open();
await nodes['ec-get-voice'].click();
assert(prepares.at(-1).allowDownload && naturalVoiceEnabled());
assert.equal(replayed, 1);
assert.equal(data.size, 1);
control.close();
assert(naturalVoiceEnabled(), 'the choice persists across speakers');
control = view();
mode = 'ready';
await control.open();
await nodes['ec-recordings'].click();
assert.deepEqual(removed, [false]);
assert(!naturalVoiceEnabled());
assert.equal(data.size, 0);
mode = 'cached';
await control.open();
await nodes['ec-get-voice'].click();
assert(!prepares.at(-1).allowDownload);
assert.equal(replayed, 2);
await control.open();
await nodes['ec-clear-voices'].click();
assert.deepEqual(removed, [false, true]);
assert(!naturalVoiceEnabled());
await control.open();
hold = new Promise(resolve => { resume = resolve; });
const closed = nodes['ec-get-voice'].click();
await tick();
control.close();
resume();
await closed;
assert(prepares.at(-1).signal.aborted);
assert.equal(replayed, 2);
assert(!naturalVoiceEnabled());
useNaturalVoice(false);
const line = 'I was the Glessners’ coachman for twenty-four years. I’ve come back to show you the stable.';
assert.equal(speechPieces(line).length, 1);
assert.equal(speechPieces(line, true).length, 2);
assert.equal(speechPieces(line, true).join(''), line);
assert.equal(speechPieces('I’m Charles Nelson. I was born in Sweden about 1848.', true).length, 1);
console.log('PASS voice consent, cancellation, saved choice, replay, removal, closure and sentence breaks');
