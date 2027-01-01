// SPDX-License-Identifier: GPL-3.0-or-later
// Optional English dictation. Only prepareAsr can fetch files. Neither a
// recording nor a transcript belongs in a request, a cache or a log.
const CDN = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/';
const MODEL = 'https://huggingface.co/onnx-community/whisper-tiny.en/resolve/794207fec2761281fe63a23a94b7e9f53a4efbc1/';
const CACHE = 'chicago4d-speech-whisper-tiny-en-v1';
const assets = [
  ['transformers.min.js', 888173, 'qlACtw54l5jaJj9fmcYr0+j80MEZJYpJPEDBgGSDZfo='],
  ['ort-wasm-simd-threaded.jsep.wasm', 21596019, 'xGZV6KlK/EUzjUyyuEBHX4jlAS1SRQmRblBQecAL+jk='],
  ['config.json', 2197, 'JR6oQ7WQGpnvpYwLmbgFLGAZqj59K69GaToRKP9gYjM='],
  ['generation_config.json', 1646, 'ey6EUe1fEY51/dmRQJ1yEZ0h0v7x66lyP2j7nFf+Xck='],
  ['preprocessor_config.json', 339, 'pqdtKMk+2yc2aeueCwY2or3bsScsMmHke3ym39usG40='],
  ['tokenizer.json', 2405679, 'XrYM7B53rutoaaK7Wo4BqEw/5dBy11NpNDAh/m9TENA='],
  ['tokenizer_config.json', 282662, 'k4ecPczdS5dvcJrNhbRHeIc/MMJ15nAm8wyh5Ml1Iww='],
  ['onnx/encoder_model_quantized.onnx', 10124993, '6T7IIvFqj9Jk596XKtF9YV6nM0t1pS1UxQwuGN1QOiU='],
  ['onnx/decoder_model_merged_quantized.onnx', 30718858, 'wFktB0lBPJYFaeHH+4BrBg1dGPPrrUqVy/mnfcbpvlI='],
].map(([file, size, sha]) => ({ file, size, sha, url: (/\.(js|wasm)$/.test(file) ? CDN : MODEL) + file }));
export const downloadMB = Math.ceil(assets.reduce((sum, a) => sum + a.size, 0) / 1e6);

async function storage() {
  try { return await globalThis.caches?.open(CACHE); } catch { return null; }
}

export async function hasAsrFiles() {
  const cache = await storage();
  return !!worker || !!(await cache?.keys().catch(() => []))?.length;
}

function supported() {
  // The single-threaded CPU build still needs WebAssembly SIMD.
  return globalThis.isSecureContext && globalThis.Worker && globalThis.URL?.createObjectURL
    && globalThis.crypto?.subtle && globalThis.WebAssembly?.validate(Uint8Array.of(
      0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11));
}

export async function asrOption() {
  if (worker) return 'ready';
  if (!supported()) return 'unavailable';
  const cache = await storage();
  const keys = await cache?.keys().catch(() => []);
  return assets.every(asset => keys?.some(k => k.url === asset.url)) ? 'cached' : 'download';
}

// Recheck saved files before executing cached code or opening the weights.
async function readAsset(cache, { url, size, sha }, signal, allowDownload) {
  signal.throwIfAborted();
  const saved = await cache?.match(url).catch(() => null);
  if (saved) {
    const blob = await saved.blob();
    if (blob.size === size) {
      const digest = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
      if (btoa(String.fromCharCode(...new Uint8Array(digest))) === sha) return blob;
    }
    await cache.delete(url).catch(() => {});
  }
  signal.throwIfAborted();
  if (!allowDownload) throw Error('Speech download required');
  const response = await fetch(url, { signal, integrity: 'sha256-' + sha, credentials: 'omit',
    referrerPolicy: 'no-referrer', cache: 'no-store' });
  if (!response.ok) throw Error('Missing speech file');
  const blob = await response.blob();
  signal.throwIfAborted();
  if (blob.size !== size) throw Error('Incomplete speech file');
  // A private or full cache must not prevent use during this visit.
  await cache?.put(url, new Response(blob)).catch(() => {});
  return blob;
}

// The worker is built from the function below so that even a cold start
// from saved files needs no worker URL on the server. Only its caller can
// supply assets. The library has no network fallback and no persistent store.
function recognitionWorker() {
  let decode;
  // Even a CPU-only pipeline can probe WebGPU when importing the runtime.
  // Keep this dedicated worker off the GPU used by the game. WebKit can
  // crash on teardown of a GPU device in a terminated worker.
  if ('gpu' in navigator) Object.defineProperty(navigator, 'gpu', { value: undefined });
  self.fetch = async () => { throw Error('Offline speech worker'); };
  async function load(files) {
    const module = URL.createObjectURL(new Blob([files['transformers.min.js']], { type: 'text/javascript' }));
    try {
      const { env, pipeline } = await import(module);
      const prefix = '/speech/whisper/';
      Object.assign(env, {
        allowLocalModels: true, allowRemoteModels: false, localModelPath: '/speech/',
        useBrowserCache: false, useCustomCache: true,
        customCache: {
          async match(path) {
            const blob = path.startsWith(prefix) && files[path.slice(prefix.length)];
            return blob ? new Response(blob) : undefined;
          },
          async put() {},
        },
      });
      // Use the bundled loader and the verified WASM bytes. Leaving the
      // default wasmPaths in place would trigger a second CDN import.
      Object.assign(env.backends.onnx.wasm, {
        numThreads: 1, proxy: false, wasmPaths: {},
        wasmBinary: new Uint8Array(await files['ort-wasm-simd-threaded.jsep.wasm'].arrayBuffer()),
      });
      decode = await pipeline('automatic-speech-recognition', 'whisper', {
        device: 'wasm', dtype: 'q8', local_files_only: true,
      });
      env.customCache = null;
    } finally { URL.revokeObjectURL(module); }
  }
  self.onmessage = async ({ data: { files, samples } }) => {
    let result;
    try {
      if (files) { await load(files); result = { ready: true }; }
      else {
        const { text } = await decode(samples, { max_new_tokens: 80, do_sample: false });
        result = { text: text.trim() };
      }
    } catch { result = { error: true }; }
    finally { samples?.fill(0); }
    self.postMessage(result);
  };
}

let worker = null, current = null, idle;
let queue = Promise.resolve();

function call(engine, payload, signal) {
  return new Promise((resolve, reject) => {
    const fail = () => end(null, new Error('Local speech recognition failed'));
    const abort = () => end(null, signal.reason);
    const timeout = setTimeout(fail, 60000);
    function end(result, error) {
      clearTimeout(timeout);
      signal.removeEventListener('abort', abort);
      engine.onmessage = engine.onerror = engine.onmessageerror = null;
      if (error) {
        engine.terminate();
        if (worker === engine) worker = null;
        reject(error);
      } else resolve(result);
    }
    engine.onmessage = ({ data }) => data?.error ? fail() : end(data);
    engine.onerror = event => { event.preventDefault(); fail(); };
    engine.onmessageerror = fail;
    signal.addEventListener('abort', abort, { once: true });
    if (signal.aborted) return abort();
    try { engine.postMessage(payload, payload.samples ? [payload.samples.buffer] : []); }
    catch { fail(); }
  });
}

async function start(signal, status, allowDownload) {
  if (worker) return;
  if (!supported()) throw Error('Speech recognition unavailable');
  const cache = await storage(), files = {};
  let received = 0;
  for (const asset of assets) {
    signal.throwIfAborted();
    status(allowDownload ? 'Opening speech files · ' + Math.floor(received / 1e6) + ' of ' + downloadMB + ' MB…'
      : 'Reading saved speech files…');
    files[asset.file] = await readAsset(cache, asset, signal, allowDownload);
    received += asset.size;
  }
  signal.throwIfAborted();
  status('Starting speech recognition…');
  const url = URL.createObjectURL(new Blob(['(', recognitionWorker.toString(), ')();'], { type: 'text/javascript' }));
  try {
    const engine = new Worker(url, { type: 'module' });
    await call(engine, { files }, signal);
    worker = engine;
  } finally { URL.revokeObjectURL(url); }
}

// One request at a time. A second press or departure stops the old worker
// even inside synchronous WASM, and cleanup cannot race a new cache read.
function run(signal, task) {
  signal?.throwIfAborted();
  clearTimeout(idle);
  current?.abort();
  const control = current = new AbortController();
  const abort = () => control.abort();
  signal?.addEventListener('abort', abort, { once: true });
  const job = queue.then(async () => {
    control.signal.throwIfAborted();
    const result = await task(control.signal);
    control.signal.throwIfAborted();
    return result;
  }).finally(() => {
    signal?.removeEventListener('abort', abort);
    if (current === control) {
      current = null;
      if (worker) idle = setTimeout(() => releaseAsr(), 180000);
    }
  });
  queue = job.catch(() => {});
  return job;
}

/** Call only after the player agrees to the download, or pass allowDownload:false. */
export async function prepareAsr({ signal, status = () => {}, allowDownload = true } = {}) {
  return run(signal, active => start(active, status, allowDownload));
}

/** Mono 16 kHz, at most 15 seconds. The caller retains ownership of the input. */
export async function transcribe(samples, { signal, status = () => {} } = {}) {
  signal?.throwIfAborted();
  if (!(samples instanceof Float32Array) || samples.length > 240000) throw TypeError('Expected up to 15 seconds of mono audio');
  let peak = 0;
  for (const value of samples) peak = Math.max(peak, Math.abs(value));
  if (!Number.isFinite(peak)) throw TypeError('Invalid audio samples');
  if (samples.length < 1600 || peak < .002) return '';
  return run(signal, async active => {
    await start(active, status, false);
    active.throwIfAborted();
    status('Listening back…');
    const { text } = await call(worker, { samples: samples.slice() }, active);
    return text;
  });
}

export function releaseAsr(forget = false) {
  clearTimeout(idle);
  current?.abort();
  const close = queue.then(async () => {
    worker?.terminate();
    worker = null;
    if (forget) await globalThis.caches?.delete(CACHE);
  });
  queue = close.catch(() => {});
  return close;
}
