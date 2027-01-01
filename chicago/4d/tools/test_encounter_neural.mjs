#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// No network, weight files, user storage or audio device. Simulate the worker
// boundary and check the lifetime of both model files and generated audio.
import assert from 'node:assert/strict';
import {
  clearNeuralReplay, downloadMB, hasNeuralFiles, neuralOption, prepareNeural, releaseNeural, renderNeural,
} from '../renderers/web/js/encounter-neural.js';

const runtime = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/';
const model = 'https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/1939ad2a8e416c0acfeecc08a694d14ef25f2231/';
const cast = { f1: 'af_heart', f2: 'af_bella', m1: 'am_fenrir', m2: 'am_michael', c1: 'af_sarah', c2: 'am_puck' };
const assets = new Map([
  [runtime + 'transformers.min.js', 888173], [runtime + 'ort-wasm-simd-threaded.jsep.wasm', 21596019],
  ['https://cdn.jsdelivr.net/npm/phonemizer@1.2.1/dist/phonemizer.js', 1322380],
  [model + 'config.json', 44], [model + 'tokenizer_config.json', 113], [model + 'tokenizer.json', 3497],
  ...Object.values(cast).map(name => [model + 'voices/' + name + '.bin', 522240]),
  [model + 'onnx/model_quantized.onnx', 92361116],
]);
const cacheName = 'chicago4d-speech-kokoro-en-v1';
const requests = [], synthesis = [], cache = new Map(), workers = new Set(), urls = new Map();
const phrase = { profile: 'f1', text: 'What makes a good friend?' };
const abort = { name: 'AbortError' };
const download = { allowDownload: true };
let privateWindow = false, count = 0, lookups = 0, fail, interrupt, hold;

globalThis.isSecureContext = true;
globalThis.caches = {
  async open(name) {
    assert.equal(name, cacheName);
    if (privateWindow) throw Error('Storage unavailable');
    return {
      async keys() { lookups++; return [...cache.keys()].map(url => ({ url })); },
      async match(key) { return cache.get(key); },
      async put(key, response) { assert(assets.has(key)); cache.set(key, response); },
      async delete(key) { return cache.delete(key); },
    };
  },
  async delete(name) { assert.equal(name, cacheName); cache.clear(); },
};
globalThis.Response = class {
  constructor(file) { this.file = file; this.ok = true; }
  async blob() { return this.file; }
};
// Stand in for verified browser responses without allocating 120 MB.
Object.defineProperty(globalThis, 'crypto', { value: { subtle: {
  async digest(algorithm, bytes) { assert.equal(algorithm, 'SHA-256'); return bytes; },
} } });
globalThis.fetch = async (url, { signal, integrity, ...options }) => {
  requests.push(url);
  assert(assets.has(url));
  assert(signal instanceof AbortSignal);
  assert.deepEqual(options, { credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' });
  assert.match(integrity, /^sha256-[a-zA-Z0-9+/]{43}=$/);
  if (interrupt && url.endsWith('.wasm')) interrupt.abort();
  if (fail === 'digest') throw TypeError('Integrity failure');
  return new Response({ size: fail === 'short' ? 1 : assets.get(url),
    arrayBuffer: async () => Buffer.from(integrity.slice(7), 'base64') });
};
URL.createObjectURL = blob => {
  const url = 'blob:fixture-' + ++count;
  urls.set(url, blob);
  return url;
};
URL.revokeObjectURL = url => assert(urls.delete(url));
globalThis.Worker = class {
  constructor(url, options) {
    assert.equal(urls.get(url)?.type, 'text/javascript');
    assert.equal(options.type, 'module');
    assert.equal(workers.size, 0);
    workers.add(this);
  }
  postMessage(data) {
    assert(workers.has(this));
    if (data.files) {
      assert.deepEqual(Object.keys(data), ['files']);
      assert.equal(Object.keys(data.files).length, assets.size);
      queueMicrotask(() => this.onmessage?.({ data: { ready: true } }));
      return;
    }
    synthesis.push(data);
    const result = fail === 'voice' ? { error: true } : { blob: new Blob(['fixture'], { type: 'audio/wav' }), seconds: 1.5 };
    const send = () => this.onmessage?.({ data: result });
    if (hold) { hold(send); hold = null; } else queueMicrotask(send);
  }
  terminate() { assert(workers.delete(this)); }
};

assert.equal(downloadMB, Math.ceil([...assets.values()].reduce((n, size) => n + size, 0) / 1e6));
for (const feature of ['Worker', 'isSecureContext', 'WebAssembly']) {
  const saved = globalThis[feature];
  globalThis[feature] = undefined;
  assert.equal(await neuralOption(), 'unavailable');
  globalThis[feature] = saved;
}
assert.equal(await neuralOption(), 'download');
assert.equal(await hasNeuralFiles(), false);
for (const allowDownload of [undefined, false, 'yes']) {
  await assert.rejects(prepareNeural({ allowDownload }), /download required/i);
}
assert.equal(await renderNeural(phrase), null);
await assert.rejects(prepareNeural({ ...download, signal: AbortSignal.abort() }), abort);
await assert.rejects(renderNeural({ ...phrase, signal: AbortSignal.abort() }), abort);
assert.deepEqual(requests, []);

fail = 'digest';
await assert.rejects(prepareNeural(download), /integrity failure/i);
fail = 'short';
await assert.rejects(prepareNeural(download), /incomplete/i);
fail = null;
assert.equal(cache.size, 0);
interrupt = new AbortController();
await assert.rejects(prepareNeural({ ...download, signal: interrupt.signal }), abort);
interrupt = null;
assert.equal(await hasNeuralFiles(), true);
assert.equal(await neuralOption(), 'download');
await releaseNeural(true);
assert.equal(await hasNeuralFiles(), false);

requests.length = 0;
await prepareNeural(download);
assert.deepEqual(requests, [...assets.keys()]);
assert.equal(await neuralOption(), 'ready');
assert.equal(urls.size, 0, 'startup module URL released');
requests.length = 0;
for (const invalid of [{ profile: '__proto__' }, { text: '  ' }, { text: null }, { text: 'a'.repeat(241) }]) {
  assert.equal(await renderNeural({ ...phrase, ...invalid }), null);
}
assert.equal(synthesis.length, 0);

async function hear(options = phrase) {
  const clip = await renderNeural(options);
  assert.equal(clip?.seconds, 1.5);
  const blob = urls.get(clip.url);
  assert.equal(blob?.type, 'audio/wav');
  URL.revokeObjectURL(clip.url);
  return { url: clip.url, blob };
}

for (const [profile, expected] of Object.entries(cast)) {
  await hear({ ...phrase, profile });
  const { voice, text, speed, sampleRate } = synthesis.at(-1);
  assert.equal(voice, expected);
  assert.equal(text, phrase.text);
  assert(speed > 0 && sampleRate >= 24000);
}
clearNeuralReplay();
synthesis.length = 0;
const [first, replay] = await Promise.all([hear(), hear()]);
assert.equal(synthesis.length, 1, 'replay after a concurrent request uses the completed reading');
assert.equal(first.blob, replay.blob);
assert.notEqual(first.url, replay.url);
await hear({ ...phrase, delivery: 'whisper' });
assert(synthesis.at(-1).speed < synthesis[0].speed);
await hear({ ...phrase, profile: 'f2' });
await hear({ ...phrase, text: phrase.text + ' Again.' });
assert.equal(synthesis.length, 4, 'distinct speed, voice and text must be rendered');
assert.equal((await hear()).blob, first.blob, 'most recent replay keeps its place');
await hear({ ...phrase, text: 'A fifth line.' });
await hear();
assert.equal(synthesis.length, 5);
await hear({ ...phrase, delivery: 'whisper' });
assert.equal(synthesis.length, 6, 'the oldest of five is evicted');
clearNeuralReplay();
assert.notEqual((await hear()).blob, first.blob, 'new conversation cannot inherit the old reading');
assert.equal(synthesis.length, 7);

// Stop after synthesis starts but before the audio can enter a new visit.
clearNeuralReplay();
const started = new Promise(resolve => { hold = resolve; });
const obsolete = renderNeural(phrase);
const finish = await started;
clearNeuralReplay();
finish();
assert.equal(await obsolete, null);
assert.equal(urls.size, 0);
await hear();
assert.equal(synthesis.length, 9, 'late completion cannot refill the replay cache');
await releaseNeural();
assert.equal(await neuralOption(), 'cached');

// A saved choice must survive a complete pack. Eviction between visits
// should free the next greeting to use recordings without fetching a model.
const choice = 'chicago4d.naturalVoices';
const prefs = new Map([[choice, 'yes']]);
globalThis.localStorage = {
  getItem: k => prefs.get(k), setItem: (k, v) => prefs.set(k, v), removeItem: k => prefs.delete(k),
};
const reader = await import('../renderers/web/js/encounter-reader.js');
assert(reader.naturalVoiceEnabled());
const before = lookups;
await Promise.all([reader.checkSavedVoices(), reader.checkSavedVoices()]);
assert(reader.naturalVoiceEnabled());
assert.equal(lookups, before + 1, 'interrupted openings share one check');
const missing = model + 'voices/af_heart.bin', file = cache.get(missing);
cache.delete(missing);
await reader.checkSavedVoices();
assert(reader.naturalVoiceEnabled(), 'do not switch voices halfway through a visit');
assert.equal(lookups, before + 1);
reader.clearNaturalReplay();
const stale = reader.checkSavedVoices();
reader.clearNaturalReplay();
await stale;
assert(reader.naturalVoiceEnabled(), 'discard a late previous visit check');
await reader.checkSavedVoices();
assert(!reader.naturalVoiceEnabled());
assert(!prefs.has(choice));
assert.deepEqual(requests, [], 'a missing voice cannot authorize another download');
cache.set(missing, file);
await reader.checkSavedVoices();
assert(!reader.naturalVoiceEnabled(), 'only the visitor may enable saved voices');
await hear();
assert.equal(synthesis.length, 10, 'model release also drops replay audio');
for (const action of ['stop', 'close']) {
  clearNeuralReplay();
  const controller = new AbortController();
  const pending = new Promise(resolve => { hold = resolve; });
  const job = renderNeural({ ...phrase, signal: controller.signal });
  await pending;
  const stopped = assert.rejects(job, abort);
  if (action === 'stop') controller.abort();
  else await releaseNeural();
  await stopped;
  assert.equal(workers.size + urls.size, 0);
}
fail = 'voice';
assert.equal(await renderNeural(phrase), null);
fail = null;
assert.equal(workers.size + urls.size, 0);
assert.equal(cache.size, assets.size);
assert.deepEqual(requests, [], 'no fetch after setup, including cold starts and failed synthesis');

const code = runtime + 'transformers.min.js';
cache.get(code).file.arrayBuffer = async () => new Uint8Array(32);
await assert.rejects(prepareNeural(), /download required/i);
assert.equal(cache.has(code), false);
assert.equal(await neuralOption(), 'download');
assert.deepEqual(requests, [], 'bad cache must not silently trigger downloads');
await prepareNeural(download);
assert.deepEqual(requests, [code], 'repair only the corrupt file after consent');
await releaseNeural(true);
privateWindow = true;
await prepareNeural(download);
await hear();
await releaseNeural(true);
assert.equal(await neuralOption(), 'download');
assert.equal(cache.size + workers.size + urls.size, 0);
console.log('PASS local voices, consent, verification, six casts, bounded replay, cold start, interruption and removal');
