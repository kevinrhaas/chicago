#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// Run the shipped selector, asset loader and reply queue. No model bytes,
// browser, public network or persistent storage are needed in the gate.
import assert from 'node:assert/strict';

// A new runtime or weight revision needs a deliberate change to this list.
const base = 'https://cdn.jsdelivr.net/npm/@wllama/wllama@4.1.0/esm/';
const js = base + 'index.js', wasm = base + 'wasm/wllama.wasm';
const weights = 'https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/9217f5db79a29953eb74d5343926648285ec7e67/qwen2.5-0.5b-instruct-q4_k_m.gguf';
const files = new Map([
  [js, [195370, 'Of5mxSWYGwCTPwHy2XTMoFH9QIysJ88Acg+NrwQhrDk=']],
  [wasm, [10126184, 'RHm7rQDh2ItDTIRjE86sPke0+5YQfmkVRueOo9mfYvU=']],
  [weights, [491400032, 'dKTajJ/bzRW9H20B1iFBDTHG/ACYb162h4JOe5PXqds=']],
]);
const messages = [{ role: 'system', content: 'Private scene context' }, { role: 'user', content: 'Where did you hide my package?' }];
const requests = [], cache = new Map(), urls = new Set(), timers = new Set(), workers = new Set();
let cacheName, failFetch, onLoad, onSlice, generating = false, loads = 0;
globalThis.isSecureContext = true;
globalThis.Worker = class {};
globalThis.LanguageModel = undefined;
globalThis.Response = class {
  constructor(bytes) { this.bytes = bytes; this.ok = true; }
  async blob() { return this.bytes; }
};
globalThis.caches = {
  async open(name) {
    assert.match(name, /^chicago4d-conversations-[a-z0-9-]+$/);
    cacheName ??= name;
    assert.equal(name, cacheName);
    return {
      async keys() { return [...cache.keys()].map(url => ({ url })); },
      async match(url) { return cache.get(url); },
      async put(url, response) {
        if (url === weights) {
          assert(response.bytes instanceof ReadableStream, 'cache the large file in bounded chunks');
          let size = 0;
          for await (const bytes of response.bytes) {
            assert(bytes.byteLength > 0 && bytes.byteLength <= 4 * 1024 * 1024);
            size += bytes.byteLength;
          }
          response = new Response({ url, size });
        }
        assert.deepEqual(await response.blob(), { url, size: files.get(url)[0] });
        cache.set(url, response);
      },
      async delete(url) { return cache.delete(url); },
    };
  },
  async delete(name) { assert.equal(name, cacheName); cache.clear(); return true; },
};
globalThis.fetch = async (url, init) => {
  requests.push(url);
  assert(files.has(url), 'only pinned public assets can be requested');
  const [size, digest] = files.get(url);
  const { signal, ...request } = init;
  assert(signal instanceof AbortSignal);
  assert.deepEqual(request, { integrity: 'sha256-' + digest, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' });
  const fixture = failFetch?.(url, signal);
  if (fixture) return fixture;
  if (url !== weights) return new Response({ url, size });
  // Reuse a single buffer to exercise all offsets, including the short tail,
  // without allocating half a gigabyte per simulated download.
  const block = new ArrayBuffer(4 * 1024 * 1024);
  let seen = 0;
  return new Response({ url, size, slice(start, end) {
    assert.equal(start, seen);
    onSlice?.(start);
    seen = Math.min(end, size);
    return { async arrayBuffer() { return seen - start === block.byteLength ? block : block.slice(0, seen - start); } };
  } });
};

// Let the real dynamic import resolve a tiny JS module instead of fetching
// a runtime. The data URL loads only the fixture in this process.
globalThis.Blob = class {
  constructor([file], { type }) { this.file = file; this.type = type; }
};
URL.createObjectURL = blob => {
  assert.equal(blob.file.url, blob.type === 'text/javascript' ? js : wasm);
  const url = blob.type === 'text/javascript' ? 'data:text/javascript,export const Wllama = globalThis.TestWllama' : 'blob:fixture/wasm';
  assert(!urls.has(url));
  urls.add(url);
  return url;
};
URL.revokeObjectURL = url => assert(urls.delete(url));
globalThis.TestWllama = class {
  constructor(paths) { assert(urls.has(paths.default)); workers.add(this); }
  async loadModel([file], config) {
    assert.equal(file.url, weights);
    assert.equal(config.n_threads, 1);
    loads++;
    onLoad?.();
  }
  async createChatCompletion({ messages: input, stream, abortSignal, onData }) {
    assert.deepEqual(input, messages);
    assert(stream && abortSignal instanceof AbortSignal);
    assert.equal(typeof onData, 'function', 'own the producer promise through cancellation');
    assert(!generating && workers.has(this), 'only one reply can own the worker');
    generating = true;
    try {
      for (const content of ['At ', 'the landing.']) {
        await Promise.resolve();
        if (abortSignal.aborted) throw Error('Operation aborted');
        onData({ choices: [{ delta: { content } }] });
      }
    } finally { generating = false; }
  }
  async exit() { assert(workers.delete(this)); }
};
globalThis.setTimeout = (fn, ms) => { assert(ms > 0); timers.add(fn); return fn; };
globalThis.clearTimeout = fn => timers.delete(fn);
const { modelOption, modelReply, prepareModel, releaseModel, downloadMB } = await import('../renderers/web/js/encounter-model.js');
const send = (mode, options = {}) => modelReply(messages, { mode, signal: new AbortController().signal, onText() {}, ...options });
const prepare = (mode, signal = new AbortController().signal) => prepareModel({ mode, signal });
function idle() {
  assert.equal(urls.size, 0, 'temporary module and wasm URLs revoked');
  assert.equal(workers.size, 0, 'worker released');
  assert.equal(timers.size, 0, 'no stale unload timer');
}

// Merely offering the feature and trying a stale cache must never download.
assert.equal(downloadMB, Math.ceil([...files.values()].reduce((sum, [size]) => sum + size, 0) / 1e6));
assert.equal(await modelOption(), 'download');
for (const mode of [undefined, 'cached', 'ready']) await assert.rejects(send(mode), /Download required/);
await assert.rejects(prepare('cached'), /Download required/);
for (const feature of ['Worker', 'isSecureContext', 'WebAssembly']) {
  const held = globalThis[feature];
  globalThis[feature] = undefined;
  assert.equal(await modelOption(), 'unavailable');
  globalThis[feature] = held;
}
let closed = false;
globalThis.LanguageModel = {
  async availability() { return 'available'; },
  async create() {
    return { async *promptStreaming() { yield 'Local'; }, destroy() { closed = true; } };
  },
};
assert.equal(await modelOption(), 'native');
await prepare('native');
assert.equal(await send('native'), 'Local');
assert(closed);
globalThis.LanguageModel = undefined;
await assert.rejects(send('native'), { name: 'NotSupportedError' });
await assert.rejects(send('download', { signal: AbortSignal.abort() }), { name: 'AbortError' });
await assert.rejects(send('download'), /Download required/, 'a question never authorizes a fetch');
assert.deepEqual(requests, []);
idle();

// A rejected integrity check, a partial asset or a cancelled load must not
// leave a usable engine. Only a new explicit download can replace a bad file.
failFetch = url => { if (url === weights) throw new TypeError('Integrity failure'); };
await assert.rejects(prepare('download'), /Integrity failure/);
assert.deepEqual([...cache.keys()], [js, wasm]);
assert.equal(loads, 0);
idle();
failFetch = url => url === weights ? new Response({ url, size: 2 }) : null;
await assert.rejects(prepare('download'), /Incomplete/);
assert(!cache.has(weights));
idle();
const interrupted = new AbortController();
failFetch = url => {
  if (url === weights) {
    interrupted.abort();
    return new Response({ url, size: files.get(url)[0] });
  }
};
await assert.rejects(prepare('download', interrupted.signal), { name: 'AbortError' });
assert(!cache.has(weights));
idle();
failFetch = null;
const partial = new AbortController();
onSlice = offset => { if (offset) partial.abort(); };
await assert.rejects(prepare('download', partial.signal), { name: 'AbortError' });
onSlice = null;
assert(!cache.has(weights), 'stopping mid-write leaves no partial file');
assert.equal(loads, 0);
idle();
const stop = new AbortController();
onLoad = () => stop.abort();
await assert.rejects(prepare('download', stop.signal), { name: 'AbortError' });
onLoad = null;
idle();
assert.equal(await modelOption(), 'cached');
requests.length = 0;
await prepare('cached');
const deltas = [];
assert.equal(await send('cached', { onText: delta => deltas.push(delta) }), 'At the landing.');
assert.deepEqual(deltas, ['At ', 'the landing.']);
assert.equal(await modelOption(), 'ready');
assert.equal(urls.size, 0);
assert.equal(workers.size, 1);
// A new speaker can start while the interrupted one is winding down.
const cancel = new AbortController(), heard = [];
const first = send('ready', { signal: cancel.signal, onText(delta) { heard.push(delta); cancel.abort(); } });
const next = send('ready');
await assert.rejects(first, { name: 'AbortError' });
assert.deepEqual(heard, ['At ']);
assert.equal(await next, 'At the landing.');
// The worker may end immediately after the last delivered delta. A
// cancellation there must still prevent the caller from saving a reply.
const final = new AbortController();
await assert.rejects(send('ready', {
  signal: final.signal, onText(delta) { if (delta === 'the landing.') final.abort(); },
}), { name: 'AbortError' });
assert.equal(loads, 2, 'active model reused after interruption');
assert.equal(timers.size, 1);
await [...timers][0]();
idle();
// Closing while a model is loading must clear even the timer installed
// during startup. No elapsed time or real worker is involved.
await Promise.all([prepare('cached'), releaseModel()]);
idle();
assert.equal(await modelOption(), 'cached');
cache.set(weights, new Response({ url: weights, size: 2 }));
await assert.rejects(send('cached'), /Download required/);
assert(!cache.has(weights));
assert.deepEqual(requests, []);
idle();
await prepare('download');
assert.deepEqual(requests, [weights]);
await releaseModel(true);
idle();
assert.equal(await modelOption(), 'download');
assert.equal(cache.size, 0);

// Without persistent storage a user can still make an explicit one-visit choice.
requests.length = 0;
globalThis.caches.open = async () => { throw new Error('Private window'); };
await assert.rejects(send('cached'), /Download required/);
assert.deepEqual(requests, []);
await prepare('download');
assert.equal(await send('ready'), 'At the landing.');
assert.deepEqual(requests, [js, wasm, weights]);
await releaseModel();
idle();
assert.equal(await modelOption(), 'download');
console.log('Conversation models, private loading, consent, integrity, cancellation and cleanup: PASS');
