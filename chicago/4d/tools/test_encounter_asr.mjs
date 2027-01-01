#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// Offline gate. No recording, public network, model bytes or real cache.
import assert from 'node:assert/strict';
import { asrOption, downloadMB, hasAsrFiles, prepareAsr, releaseAsr, transcribe } from '../renderers/web/js/encounter-asr.js';

const runtime = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/';
const weights = 'https://huggingface.co/onnx-community/whisper-tiny.en/resolve/794207fec2761281fe63a23a94b7e9f53a4efbc1/';
const allowed = new Set([
  runtime + 'transformers.min.js', runtime + 'ort-wasm-simd-threaded.jsep.wasm',
  ...['config.json', 'generation_config.json', 'preprocessor_config.json', 'tokenizer.json',
    'tokenizer_config.json', 'onnx/encoder_model_quantized.onnx', 'onnx/decoder_model_merged_quantized.onnx'].map(p => weights + p),
]);
const sizes = [888173, 21596019, 2197, 1646, 339, 2405679, 282662, 10124993, 30718858];
const cacheName = 'chicago4d-speech-whisper-tiny-en-v1';
const requests = [], cache = new Map(), workers = new Set(), urls = new Set();
const samples = new Float32Array(32000).fill(.125);
let interrupt, noStorage = false, hold, fail, cold = 0;
globalThis.isSecureContext = true;
globalThis.caches = {
  async open(name) {
    assert.equal(name, cacheName);
    if (noStorage) throw Error('Private browsing');
    return {
      async match(key) { return cache.get(key); },
      async keys() { return [...cache.keys()].map(url => ({ url })); },
      async put(key, response) { cache.set(key, response); },
      async delete(key) { return cache.delete(key); },
    };
  },
  async delete(name) { assert.equal(name, cacheName); cache.clear(); },
};
globalThis.Response = class {
  constructor(data) { this.data = data; this.ok = true; }
  async blob() { return this.data; }
};
Object.defineProperty(globalThis, 'crypto', { value: { subtle: {
  async digest(algorithm, bytes) { assert.equal(algorithm, 'SHA-256'); return bytes; },
} } });
globalThis.fetch = async (url, { signal, integrity, ...options }) => {
  assert(allowed.has(url));
  assert(signal instanceof AbortSignal);
  assert.match(integrity, /^sha256-[a-zA-Z0-9+/]{43}=$/);
  assert.deepEqual(options, { credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' });
  const size = sizes[[...allowed].indexOf(url)];
  requests.push(url);
  if (interrupt && url.endsWith('.wasm')) interrupt.abort();
  if (fail === 'integrity') throw TypeError('Integrity failure');
  return new Response({ size: fail === 'short' ? 1 : size, arrayBuffer: async () => Buffer.from(integrity.slice(7), 'base64') });
};
URL.createObjectURL = src => {
  assert.equal(src.type, 'text/javascript');
  const url = 'blob:worker-' + ++cold;
  urls.add(url);
  return url;
};
URL.revokeObjectURL = url => assert(urls.delete(url));
globalThis.Worker = class {
  constructor(url, options) {
    assert(urls.has(url));
    assert.equal(options.type, 'module');
    assert.equal(workers.size, 0);
    workers.add(this);
  }
  postMessage(payload, transfers) {
    assert(workers.has(this));
    if (payload.files) {
      assert.equal(Object.keys(payload.files).length, allowed.size);
      queueMicrotask(() => this.onmessage?.({ data: { ready: true } }));
      return;
    }
    const copy = payload.samples;
    assert.deepEqual(copy, samples);
    assert.notEqual(copy.buffer, samples.buffer, 'do not detach the recording owned by the caller');
    assert.deepEqual(transfers, [copy.buffer]);
    const received = structuredClone(copy, { transfer: transfers });
    assert.equal(copy.byteLength, 0);
    received.fill(0);
    if (hold) { hold(); hold = null; return; }
    queueMicrotask(() => this.onmessage?.({ data: fail === 'decoder' ? { error: true } : { text: 'How do I get to the river?' } }));
  }
  terminate() { assert(workers.delete(this)); }
};

assert.equal(downloadMB, Math.ceil(sizes.reduce((a, b) => a + b) / 1e6));
for (const feature of ['Worker', 'isSecureContext', 'WebAssembly']) {
  const old = globalThis[feature];
  globalThis[feature] = undefined;
  assert.equal(await asrOption(), 'unavailable');
  globalThis[feature] = old;
}
assert.equal(await asrOption(), 'download');
await assert.rejects(prepareAsr({ allowDownload: false }), /download required/i);
await assert.rejects(transcribe(samples), /download required/i);
await assert.rejects(prepareAsr({ signal: AbortSignal.abort() }), { name: 'AbortError' });
await assert.rejects(transcribe(samples, { signal: AbortSignal.abort() }), { name: 'AbortError' });
assert.equal(await transcribe(new Float32Array(16000)), '');
for (const invalid of [new Float32Array(240001), new Int16Array(4000), Float32Array.of(NaN)]) {
  await assert.rejects(transcribe(invalid), TypeError);
}
assert.deepEqual(requests, []);

fail = 'integrity';
await assert.rejects(prepareAsr(), /Integrity failure/);
fail = 'short';
await assert.rejects(prepareAsr(), /Incomplete/);
assert.equal(cache.size, 0);
fail = null;
interrupt = new AbortController();
await assert.rejects(prepareAsr({ signal: interrupt.signal }), { name: 'AbortError' });
interrupt = null;
assert.equal(await hasAsrFiles(), true);
assert.equal(await asrOption(), 'download');
await releaseAsr(true);
assert.equal(await hasAsrFiles(), false);

requests.length = 0;
await prepareAsr();
assert.deepEqual(requests, [...allowed]);
assert.equal(await asrOption(), 'ready');
requests.length = 0;
const heard = 'How do I get to the river?';
assert.equal(await transcribe(samples), heard);
await releaseAsr();
assert.equal(await asrOption(), 'cached');
assert.equal(await transcribe(samples), heard);
assert.equal(cold, 2);
for (const reason of ['cancel', 'replace', 'close']) {
  const controller = new AbortController();
  const running = new Promise(resolve => { hold = resolve; });
  const first = transcribe(samples, { signal: controller.signal });
  await running;
  const stopped = assert.rejects(first, { name: 'AbortError' });
  if (reason === 'cancel') controller.abort();
  if (reason === 'replace') assert.equal(await transcribe(samples), heard);
  if (reason === 'close') await releaseAsr();
  await stopped;
  assert.equal(samples.length, 32000);
  assert.equal(samples[0], .125);
}
fail = 'decoder';
await assert.rejects(transcribe(samples), /recognition failed/);
fail = null;
assert.equal(workers.size + urls.size, 0);

// An incorrect cache entry must never be executed or downloaded silently.
cache.get(runtime + 'transformers.min.js').data.arrayBuffer = async () => new Uint8Array(32);
await assert.rejects(transcribe(samples), /download required/i);
assert.equal(await asrOption(), 'download');
assert.deepEqual(requests, []);
await releaseAsr(true);
noStorage = true;
await prepareAsr();
assert.equal(await transcribe(samples), heard);
await releaseAsr(true);
assert.equal(await asrOption(), 'download');
assert.equal(cache.size + workers.size + urls.size, 0);
console.log('PASS local English dictation, explicit consent, cache, cancellation, caller-owned samples and removal');
