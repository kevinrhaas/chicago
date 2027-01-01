// SPDX-License-Identifier: GPL-3.0-or-later
// Optional text inference. Only fixed, versioned public files are fetched.
// Nothing here needs the player's name, save, location or question to fetch a file.
import { nativeReady, nativeReply } from './encounter-native.js';

const CDN = 'https://cdn.jsdelivr.net/npm/@wllama/wllama@4.1.0/esm/';
const WEIGHTS = 'https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/9217f5db79a29953eb74d5343926648285ec7e67/qwen2.5-0.5b-instruct-q4_k_m.gguf';
const CACHE = 'chicago4d-conversations-qwen25-v1';
const assets = [
  [CDN + 'index.js', 195370, 'Of5mxSWYGwCTPwHy2XTMoFH9QIysJ88Acg+NrwQhrDk='],
  [CDN + 'wasm/wllama.wasm', 10126184, 'RHm7rQDh2ItDTIRjE86sPke0+5YQfmkVRueOo9mfYvU='],
  [WEIGHTS, 491400032, 'dKTajJ/bzRW9H20B1iFBDTHG/ACYb162h4JOe5PXqds='],
];
export const downloadMB = Math.ceil(assets.reduce((sum, a) => sum + a[1], 0) / 1e6);

async function storage() {
  try { return await globalThis.caches?.open(CACHE); } catch { return null; }
}
export async function modelOption() {
  if (engine) return 'ready';
  if (await nativeReady()) return 'native';
  if (!globalThis.isSecureContext || !globalThis.WebAssembly || !globalThis.Worker) return 'unavailable';
  const cache = await storage();
  const keys = await cache?.keys().catch(() => []);
  return assets.every(([url]) => keys?.some(k => k.url === url)) ? 'cached' : 'download';
}
export async function hasModelFiles() {
  if (engine) return true;
  const cache = await storage();
  return !!(await cache?.keys().catch(() => []))?.length;
}
// WebKit can overflow its blob transfer buffer when Cache Storage consumes
// a whole GGUF at once. Pull bounded slices into one atomic cache entry.
function weightStream(blob, signal) {
  let offset = 0;
  return new ReadableStream({
    async pull(controller) {
      signal.throwIfAborted();
      const bytes = await blob.slice(offset, offset + 4 * 1024 * 1024).arrayBuffer();
      signal.throwIfAborted();
      if (!bytes.byteLength) throw Error('Incomplete model file');
      controller.enqueue(new Uint8Array(bytes));
      offset += bytes.byteLength;
      if (offset === blob.size) controller.close();
    },
  });
}
async function file(cache, spec, signal, allowDownload) {
  const [url, size, sha] = spec;
  signal.throwIfAborted();
  const hit = await cache?.match(url).catch(() => null);
  if (hit) {
    const blob = await hit.blob();
    if (blob.size === size) return blob;
    await cache.delete(url).catch(() => {});
  }
  if (!allowDownload) throw Error('Download required');
  const response = await fetch(url, { signal, integrity: 'sha256-' + sha, credentials: 'omit',
    referrerPolicy: 'no-referrer', cache: 'no-store' });
  if (!response.ok) throw Error('Missing model file');
  const blob = await response.blob();
  signal.throwIfAborted();
  if (blob.size !== size) throw Error('Incomplete model file');
  // A private window may have no persistent cache. Still use the verified bytes this visit.
  if (cache) {
    try {
      const body = url === WEIGHTS ? weightStream(blob, signal) : blob;
      await cache.put(url, new Response(body));
    } catch { signal.throwIfAborted(); }
  }
  return blob;
}

let engine = null;
let busy = null;
let unload;
const silent = () => {};
async function startWasm({ signal, allowDownload, status = silent }) {
  const cache = await storage();
  status('Opening the language tools…');
  const js = await file(cache, assets[0], signal, allowDownload);
  const wasm = await file(cache, assets[1], signal, allowDownload);
  const moduleURL = URL.createObjectURL(new Blob([js], { type: 'text/javascript' }));
  const wasmURL = URL.createObjectURL(new Blob([wasm], { type: 'application/wasm' }));
  let model;
  try {
    const { Wllama } = await import(moduleURL);
    signal.throwIfAborted();
    model = new Wllama({ default: wasmURL }, { logger: { debug: silent, log: silent, warn: silent, error: silent } });
    status(allowDownload ? 'Downloading the model · 491 MB…' : 'Reading the saved model…');
    const weights = await file(cache, assets[2], signal, allowDownload);
    signal.throwIfAborted();
    status('Starting the model on this device…');
    await model.loadModel([weights], { n_ctx: 1536, n_threads: 1, n_batch: 128, n_ubatch: 128, n_gpu_layers: 0 });
    signal.throwIfAborted();
    engine = model;
  } finally {
    URL.revokeObjectURL(moduleURL);
    URL.revokeObjectURL(wasmURL);
    if (model && engine !== model) await model.exit().catch(silent);
  }
}

export async function releaseModel(forget = false) {
  while (busy) await busy.catch(silent);
  clearTimeout(unload);
  const current = engine;
  engine = null;
  await current?.exit().catch(silent);
  if (forget) await globalThis.caches?.delete(CACHE);
}

async function reply(messages, { signal, mode, onText, status = silent }) {
  signal.throwIfAborted();
  if (mode === 'native') return nativeReply(messages, { signal, onText });
  // Downloads are exclusive to the separate, explicit prepare action.
  if (!engine) await startWasm({ signal, allowDownload: false, status });
  signal.throwIfAborted();
  status('Thinking…');
  let full = '';
  // Await the worker's own promise, including cancellation. With the
  // iterator API an early exit can leave the producer rejecting its next
  // chunk after the consumer (and its error handler) has already gone.
  try {
    await engine.createChatCompletion({
      messages, stream: true, max_tokens: 84, temperature: .65, top_p: .9, repeat_penalty: 1.14,
      abortSignal: signal,
      onData(chunk) {
        signal.throwIfAborted();
        const delta = chunk.choices?.[0]?.delta?.content;
        if (delta) { full += delta; onText(delta); }
      },
    });
  } catch (error) {
    signal.throwIfAborted();
    throw error;
  }
  signal.throwIfAborted();
  return full;
}

// A fast speaker change may arrive while the old worker is winding down.
async function run(opts, start) {
  while (busy) await busy.catch(silent);
  opts.signal.throwIfAborted();
  clearTimeout(unload);
  busy = start();
  try { return await busy; }
  finally {
    busy = null;
    if (engine) unload = setTimeout(() => releaseModel(), 3 * 60 * 1000);
  }
}

export function prepareModel(opts) {
  return run(opts, async () => {
    if (opts.mode !== 'native' && !engine) {
      await startWasm({ ...opts, allowDownload: opts.mode === 'download' });
    }
  });
}

export function modelReply(messages, opts) {
  return run(opts, () => reply(messages, opts));
}
