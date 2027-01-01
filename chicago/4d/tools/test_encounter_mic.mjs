#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// No browser permission or model files. Exercise the real capture lifecycle.
import assert from 'node:assert/strict';
import { localRecognizer, nativeQuestion, recordedQuestion, utterance } from '../renderers/web/js/encounter-capture.js';
import { microphone } from '../renderers/web/js/encounter-mic.js';

let rec, began = 0, aborted = 0, state = 'available';
class Local {
  static async available(options) {
    assert.deepEqual(options, { langs: ['en-US'], processLocally: true });
    return state;
  }
  constructor() { rec = this; }
  get processLocally() { return this.local; }
  set processLocally(value) { this.local = value; }
  start() {
    assert(this.processLocally && !this.continuous && this.lang === 'en-US');
    began++;
    this.onstart();
  }
  stop() { this.onend(); }
  abort() { aborted++; }
}
const host = { isSecureContext: true, SpeechRecognition: Local };
const result = (transcript, isFinal = true) => ({
  results: [Object.assign([{ transcript }], { isFinal })],
});
assert.equal(await localRecognizer({ SpeechRecognition: class NetworkOnly { static available() { throw Error(); } } }), null);
for (state of ['unavailable', 'downloadable', 'downloading']) assert.equal(await localRecognizer(host), null);
state = 'available';
assert.equal(await localRecognizer(host), Local);
class Ignoring extends Local { get processLocally() { return false; } set processLocally(value) {} }
const controller = new AbortController();
const interim = [], native = { signal: controller.signal, listening() {}, interim: t => interim.push(t) };
await assert.rejects(nativeQuestion(Ignoring, native), { name: 'NotSupportedError' });
assert.equal(began, 0);
const heard = nativeQuestion(Local, native);
rec.onresult(result('Give me the', false));
assert.deepEqual(interim, ['Give me the']);
rec.onresult(result(' What is that? '));
assert.equal(await heard, 'What is that?');
assert.equal(rec.onresult, null);
const denied = nativeQuestion(Local, native);
rec.onerror({ error: 'not-allowed' });
await assert.rejects(denied, { name: 'NotAllowedError' });
const blockedEngine = nativeQuestion(Local, native);
rec.onerror({ error: 'service-not-allowed' });
await assert.rejects(blockedEngine, { name: 'NotSupportedError' });
const interrupted = nativeQuestion(Local, native);
controller.abort();
await assert.rejects(interrupted, { name: 'AbortError' });
assert.equal(aborted, 4);

for (const rate of [8000, 16000, 44100, 48000]) {
  const audio = utterance(rate);
  const silence = new Float32Array(rate / 10);
  const speech = silence.map((_, i) => .15 * Math.sin(2 * Math.PI * 350 * i / rate));
  for (let i = 0; i < 8; i++) assert(!audio.add(silence).done);
  for (let i = 0; i < 6; i++) assert(!audio.add(speech).done);
  for (let i = 0; i < 10; i++) assert(!audio.add(silence).done);
  assert(audio.add(silence).done);
  const data = audio.take();
  assert.equal(data.length, 19200, 'speech with short pre/post-roll in 16 kHz samples');
  assert(data.every(Number.isFinite));
  assert(data.some(n => n > .1));
  audio.clear();
  const quiet = utterance(rate);
  for (let i = 0; i < 69; i++) assert(!quiet.add(silence).done);
  assert(quiet.add(silence).done);
  assert.throws(() => quiet.take(), { name: 'NoSpeech' });
  const long = utterance(rate);
  for (let i = 0; i < 149; i++) assert(!long.add(speech).done);
  assert(long.add(speech).done);
  assert.equal(long.take().length, 240000);
}

let grants, stops = 0, closes = 0, processor;
const stream = { getTracks: () => [{ stop() { stops++; }, addEventListener() {} }] };
const audioHost = {
  isSecureContext: true,
  navigator: { mediaDevices: { getUserMedia(options) {
    assert.equal(options.video, false);
    assert.equal(options.audio.channelCount, 1);
    return new Promise(resolve => { grants = resolve; });
  } } },
  AudioContext: class {
    sampleRate = 48000;
    audioWorklet = { addModule: async url => assert.match(url, /^blob:/) };
    async resume() {}
    async close() { closes++; }
    createMediaStreamSource() { return { connect() {}, disconnect() {} }; }
  },
  AudioWorkletNode: class {
    port = { close() {} };
    constructor() { processor = this; }
    connect() {}
    disconnect() {}
  },
};
const tick = () => new Promise(r => setImmediate(r));
const late = new AbortController();
const permission = recordedQuestion({ signal: late.signal }, audioHost);
late.abort();
await assert.rejects(permission, { name: 'AbortError' });
grants(stream);
await tick();
assert.equal(stops, 1, 'release a permission grant that arrives after close');
assert.equal(closes, 1);
let received, downloaded = 0, removed = 0, delivered = [], recording, online = 'download';
const engine = {
  downloadMB: 67,
  async asrOption() { return online; },
  async prepareAsr({ allowDownload }) { assert(allowDownload); downloaded++; online = 'ready'; },
  async transcribe(data) { received = data; return '  Tell me  your story. '; },
  async releaseAsr(forget) { assert(forget); removed++; },
  async hasAsrFiles() { return true; },
};
const nodes = {};
function make(tag, cls) {
  const el = { tag, cls, style: { setProperty() {}, removeProperty() {} }, kids: [],
    append(...children) { this.kids.push(...children); }, replaceChildren(...children) { this.kids = children; },
    setAttribute(k, v) { this[k] = v; }, insertBefore() {}, querySelector() {}, focus() {}, remove() {} };
  nodes[cls] = el;
  return el;
}
function button(cls, text, click) { return Object.assign(make('button', cls), { text, click }); }
function control(browser) {
  return microphone({ make, button, host: browser, form: make(), input: { value: '', maxLength: 160 },
    load: async () => engine, reachable: () => true, interrupt() {}, submit: text => delivered.push(text) });
}
const mic = control(audioHost);
await mic.key.click();
assert.equal(downloaded, 0);
nodes['ec-mic-tools'].kids.at(-1).click();
assert.equal(downloaded, 0);
await mic.key.click();
await nodes['ec-get-mic'].click();
assert.equal(downloaded, 1);
assert(!processor, 'setup never opens a mic');
async function start() {
  recording = mic.key.click();
  await tick();
  grants(stream);
  await tick();
  assert.equal(mic.key['aria-pressed'], 'true');
  for (let i = 0; i < 8; i++) processor.port.onmessage({ data: new Float32Array(2048).fill(.2) });
}
await start();
await mic.key.click();
await recording;
assert.equal(stops, 2);
assert(received.length && received.every(v => v === 0));
assert.deepEqual(delivered, ['Tell me your story.']);
await start();
mic.cancel();
await recording;
assert.equal(stops, 3);
assert.equal(processor.port.onmessage, null);
assert.equal(closes, 3);
mic.settings(make('div', 'settings'));
await tick();
await nodes['ec-forget-mic'].click();
assert.equal(removed, 1);
mic.close();
const direct = control(host);
const waiting = direct.key.click();
await tick();
rec.onresult(result('Take it', false));
direct.close();
await waiting;
assert.equal(rec.onresult, null);
assert.deepEqual(delivered, ['Tell me your story.'], 'interim and interrupted requests never dispatch');
console.log('PASS on-device recognition, permission, silence, 16 kHz audio, consent, one-turn cleanup and cancellation');

// The optional exchange only advances on a completed audible reply. Short
// sounds, pending work, cancellation and stale events never reopen capture.
const turns = [], poses = [];
const document = { hidden: false };
let audible = false, enables = 0;
const multi = microphone({ make, button, host: { ...host, document }, form: make(),
  input: { value: '', maxLength: 160 }, load: async () => engine, reachable: () => true,
  soundOn: () => audible, enable() { enables++; audible = true; },
  interrupt() {}, submit: text => turns.push(text), attend: level => poses.push(level) });
const choose = async () => {
  multi.settings(make('div','settings'));
  nodes['ec-keep'].click();
  await tick();
  assert(!multi.panel.hidden && nodes['ec-start-talk']);
  const answer = nodes['ec-start-talk'].click();
  await tick();
  assert.equal(multi.key['aria-pressed'], 'true');
  return { answer };
};
const waitForNext = () => new Promise(resolve => setTimeout(resolve, 550));
const reply = () => { multi.voice('speaking'); multi.voice('done'); multi.voice('done'); };
const first = began;
const { answer } = await choose();
assert.equal(enables, 1);
assert.equal(began, first + 1);
rec.onresult(result('My', false));
assert.equal(poses.at(-1), .25);
rec.onresult(result('My question.'));
await answer;
assert.equal(poses.at(-1), null);
assert.equal(rec.onresult, null);
multi.voice('done');
multi.voice('waiting');
await waitForNext();
assert.equal(began, first + 1);
for (let i = 2; i <= 5; ++i) {
  reply();
  await waitForNext();
  assert.equal(began, first + i);
  assert.equal(turns.length, i - 1);
  rec.onresult(result('Another question.'));
  await tick();
}
assert(multi.panel.hidden);
reply();
await waitForNext();
assert.equal(began, first + 5);
assert.equal(turns.length, 5);
for (const stop of ['voice', 'blur', 'caption', 'button', 'hidden', 'sleep']) {
  const pending = await choose();
  const count = began, n = turns.length;
  rec.onresult(result(stop === 'voice' ? 'Please, stop listening now.' : 'What about you?'));
  await pending.answer;
  assert.equal(turns.length, n + Number(stop !== 'voice'));
  if (stop === 'caption') multi.voice('caption');
  reply();
  if (stop === 'blur') multi.blur();
  if (stop === 'button') nodes['ec-stop-talk'].click();
  if (stop === 'hidden') document.hidden = true;
  const now = Date.now;
  if (stop === 'sleep') Date.now = () => now() + 180000;
  try { await waitForNext(); } finally { Date.now = now; }
  document.hidden = false;
  assert.equal(began, count, stop);
  assert.equal(multi.key['aria-pressed'], 'false');
}
multi.close();
let answerProbe;
const delayed = control({ ...host, document, SpeechRecognition: class extends Local {
  static available() { return new Promise(resolve => { answerProbe = resolve; }); }
} });
const beforeBlur = began;
const granting = delayed.key.click();
document.hasFocus = () => false;
answerProbe('available');
await granting;
assert.equal(began, beforeBlur, 'the tab lost focus during the availability check');
delayed.close();
console.log('PASS five spoken turns, narration boundaries, listener cues, explicit and automatic stops');
