#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// Exercise Chrome's Prompt API contract without installing a model.
import assert from 'node:assert/strict';
import { nativeReady, nativeReply } from '../renderers/web/js/encounter-native.js';
import { freeChat } from '../renderers/web/js/encounter-free-chat.js';

const messages = [
  { role: 'system', content: 'You are minding the ferry.' },
  { role: 'user', content: 'Is this the crossing?' },
  { role: 'assistant', content: 'It is.' },
  { role: 'user', content: 'Which bank?' },
];
const text = [{ type: 'text', languages: ['en'] }];
const options = { expectedInputs: text, expectedOutputs: text };
const original = Object.getOwnPropertyDescriptor(globalThis, 'LanguageModel');
const install = value => Object.defineProperty(globalThis, 'LanguageModel', { configurable: true, value });
try {
  install(undefined);
  assert.equal(await nativeReady(), false);
  let status = 'available', created = 0, destroyed = 0, prompted = 0;
  let lastOptions, lastPrompt, lastProbe;
  let stream = () => new ReadableStream({
    start(out) { for (const word of ['West', ' ', 'west', '.']) out.enqueue(word); out.close(); },
  });
  const model = {
    async availability(request) { lastProbe = request; return status; },
    async create(request) {
      created++;
      lastOptions = request;
      return {
        promptStreaming(prompt, { signal }) {
          prompted++;
          lastPrompt = prompt;
          assert.equal(signal, request.signal);
          return stream(signal);
        },
        destroy() { destroyed++; },
      };
    },
  };
  install({ ...model, availability() { throw new Error('Access denied'); } });
  assert.equal(await nativeReady(), false);
  install(model);
  assert.equal(await nativeReady(), true);
  assert.deepEqual(lastProbe, options);
  // A positive probe must not be cached if Chrome later evicts the model.
  for (status of ['downloadable', 'downloading', 'unavailable', 'unknown']) {
    await assert.rejects(nativeReply(messages), { name: 'NotSupportedError' });
    assert.equal(await nativeReady(), false);
  }
  status = 'available';
  await assert.rejects(nativeReply(messages.slice(0, -1)), TypeError);
  await assert.rejects(nativeReply(messages, { signal: AbortSignal.abort() }), { name: 'AbortError' });
  assert.equal(created, 0);

  const deltas = [], controller = new AbortController();
  const answer = await nativeReply(messages, { signal: controller.signal, onText: chunk => deltas.push(chunk) });
  assert.deepEqual(lastOptions, { ...options, signal: controller.signal, initialPrompts: messages.slice(0, -1) });
  assert.equal(lastPrompt, messages.at(-1).content);
  assert.deepEqual(deltas, ['West', ' ', 'west', '.']);
  assert.equal(answer, 'West west.');
  assert.equal(destroyed, 1);

  const stop = new AbortController(), heard = [];
  await assert.rejects(nativeReply([messages.at(-1)], { signal: stop.signal,
    onText(chunk) { heard.push(chunk); stop.abort(); },
  }), { name: 'AbortError' });
  assert.deepEqual(lastOptions.initialPrompts, [], 'a new speaker inherits no private history');
  assert.deepEqual(heard, ['West']);
  assert.equal(destroyed, 2);

  await assert.rejects(nativeReply(messages, { onText() { throw new Error('Card gone'); } }), /Card gone/);
  stream = () => new ReadableStream({ start(out) { out.error(new Error('Model stopped')); } });
  await assert.rejects(nativeReply(messages), /Model stopped/);
  stream = () => new ReadableStream({ start(out) { out.close(); } });
  await assert.rejects(nativeReply(messages), /no text/);
  const cancel = new AbortController();
  install({ ...model, async create(request) { cancel.abort(); return model.create(request); } });
  await assert.rejects(nativeReply(messages, { signal: cancel.signal }), { name: 'AbortError' });
  assert.equal(prompted, 5, 'late session never starts a reply');
  assert.equal(created, 6);
  assert.equal(destroyed, created, 'all sessions released');

  // Exercise the visit boundary with a controlled stream. In particular a
  // new question or a close cannot let a late model response execute Ask.
  install(model);
  let offers = 0;
  let toggle, finish, stops = 0, seen = [], written = [], sampleLine = 'I like the sound of the river.';
  const element = () => ({ append() {}, replaceChildren() {}, setAttribute() {}, focus() {} });
  const chat = freeChat({ make: element, voiceOffer: () => { offers++; return element(); }, button: (id, _, click) => {
    if (id === 'ec-chat') toggle = click;
    return element();
  }, body: { prepend() {} }, controls: { insertBefore() {} }, input: element(), send: element(),
  who: { scene: '1835', personId: 'fullerton_alexander', age: 30 }, actor: {}, where: () => ({}),
  soundOn: () => false, player: { stop() { stops++; } }, paintSound() {}, meter() {}, reachable: () => true,
  show: turn => seen.push(turn), extend() {}, scripted: q => written.push(q) });
  assert.equal(chat.submit('Tell me your story'), false);
  await toggle();
  assert(chat.active);
  assert.equal(offers, 1);
  const beforeToggle = stops;
  await toggle();
  assert.equal(stops, beforeToggle + 1, 'switching off also stops a recorded choice');
  await toggle();
  const ask = async question => {
    const start = new Promise(resolve => {
      stream = () => new ReadableStream({ start(out) {
        finish = () => { out.enqueue(sampleLine); out.close(); };
        resolve();
      } });
    });
    assert(chat.submit(question));
    await start;
  };
  const flush = () => new Promise(resolve => setImmediate(resolve));
  await ask('What makes you happy?');
  finish();
  await flush();
  assert.equal(seen.length, 1);
  assert.equal(seen[0].text, sampleLine);
  assert.deepEqual(seen[0].effects, []);
  await ask('Why do you like that?');
  assert.equal(lastOptions.initialPrompts.at(-1).content, sampleLine);
  const beforeReplay = stops;
  chat.replay(seen[0]);
  assert.equal(stops, beforeReplay, 'pending generation cannot restart a previous answer');
  sampleLine = 'I will give you gold coins.';
  finish();
  await flush();
  assert.deepEqual(written, ['Why do you like that?']);
  await ask('What would you miss?');
  chat.close();
  finish(); // Simulate a chunk already in flight when the dialog closed.
  await flush();
  assert.equal(written.length, 1);
  assert.equal(seen.length, 1);
  assert.equal(destroyed, created);
} finally {
  if (original) Object.defineProperty(globalThis, 'LanguageModel', original);
  else delete globalThis.LanguageModel;
}
console.log('Local Prompt API availability, text streaming, cancellation and speaker isolation: PASS');
