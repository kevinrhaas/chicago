// SPDX-License-Identifier: GPL-3.0-or-later
// Optional local English speech, Kokoro v1 Q8. Only prepareNeural can
// download anything, and only fixed assets. Never persist dialogue or PCM.
const JS = 'https://cdn.jsdelivr.net/npm/';
const RUNTIME = JS + '@huggingface/transformers@3.8.1/dist/';
const MODEL = 'https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/1939ad2a8e416c0acfeecc08a694d14ef25f2231/';
const CACHE = 'chicago4d-speech-kokoro-en-v1';
const voices = { f1: 'af_heart', f2: 'af_bella', m1: 'am_fenrir', m2: 'am_michael', c1: 'af_sarah', c2: 'am_puck' };
const assets = [
  ['transformers.min.js', 888173, 'qlACtw54l5jaJj9fmcYr0+j80MEZJYpJPEDBgGSDZfo=', RUNTIME],
  ['ort-wasm-simd-threaded.jsep.wasm', 21596019, 'xGZV6KlK/EUzjUyyuEBHX4jlAS1SRQmRblBQecAL+jk=', RUNTIME],
  ['phonemizer.js', 1322380, 'GTSB9HT3weqB3zGV0YtF3473JU29zLPxk9YCFcSJe+w=', JS + 'phonemizer@1.2.1/dist/'],
  ['config.json', 44, '3zS0+TCyNEfNTcQQ+r+0LrPyToA+bD+X1hj7NZOAo28='],
  ['tokenizer_config.json', 113, 'vhywZtbvawdLPxXmpt0hrIj/PNrt8yXwqu1obHD3XSA='],
  ['tokenizer.json', 3497, 'd6AsjhZEEymbS0xAOxT44OHBtyfbTUagnWMnuGEGCjQ='],
  ['voices/af_heart.bin', 522240, '1YPM/zzcovf65TXLmYrAfp/LkPCXN7mkH6JzTsRKjws='],
  ['voices/af_bella.bin', 522240, '9p2DYgm3jrjGbnXjzaSR4m6oOKNnQlfp1OVwPLr1XIs='],
  ['voices/am_fenrir.bin', 522240, 'wnmJ90H37jTSc6OdillcwIN9NfXO2aKbfMFiYUYW30M='],
  ['voices/am_michael.bin', 522240, 'HR8h3Y2jnDBwXNTHXQOdJl6bxKKpPtCbyeGxIl65W6E='],
  ['voices/af_sarah.bin', 522240, 'RAn7wSWvq6zGFdlNtTmNhHAGpzewJH1okrepoAB6Lwo='],
  ['voices/am_puck.bin', 522240, '/Pc8mJAz6SM+C5hxPspgDIx03MFhSzcAnVRQ/0oidKA='],
  ['onnx/model_quantized.onnx', 92361116, '+66SV+HgX/xyfpUe+bnJhBjm158cm2sTvVn1yQKKFHg='],
].map(([file, size, hash, origin = MODEL]) => ({ file, size, hash, url: origin + file }));
export const downloadMB = Math.ceil(assets.reduce((sum, a) => sum + a.size, 0) / 1e6);

function supported() {
  // This CPU backend requires WASM SIMD, but no GPU or cross-origin isolation.
  return globalThis.isSecureContext && globalThis.Worker && globalThis.URL?.createObjectURL
    && globalThis.crypto?.subtle && globalThis.WebAssembly?.validate(Uint8Array.of(
      0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11));
}

async function storage() {
  try { return await globalThis.caches?.open(CACHE); } catch { return null; }
}

async function savedFiles() {
  const cache = await storage();
  return new Set((await cache?.keys().catch(() => []))?.map(request => request.url));
}

export async function hasNeuralFiles() {
  return !!worker || (await savedFiles()).size > 0;
}

export async function neuralOption() {
  if (worker) return 'ready';
  if (!supported()) return 'unavailable';
  const saved = await savedFiles();
  return assets.every(({ url }) => saved.has(url)) ? 'cached' : 'download';
}

async function read(cache, { url, size, hash }, signal, allowDownload) {
  const saved = await cache?.match(url).catch(() => null);
  signal.throwIfAborted();
  if (saved) {
    const blob = await saved.blob();
    if (blob.size === size) {
      const digest = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
      if (btoa(String.fromCharCode(...new Uint8Array(digest))) === hash) return blob;
    }
    await cache.delete(url).catch(() => {});
  }
  signal.throwIfAborted();
  if (allowDownload !== true) throw Error('Voice download required');
  const response = await fetch(url, { signal, integrity: 'sha256-' + hash, credentials: 'omit',
    referrerPolicy: 'no-referrer', cache: 'no-store' });
  if (!response.ok) throw Error('Voice file unavailable');
  const blob = await response.blob();
  signal.throwIfAborted();
  if (blob.size !== size) throw Error('Incomplete voice file');
  await cache?.put(url, new Response(blob)).catch(() => {});
  return blob;
}

// Imports and network access are separated from the input. The worker only
// receives text after loading the verified assets, even on a cold offline start.
function speechWorker() {
  if ('gpu' in navigator) Object.defineProperty(navigator, 'gpu', { value: undefined });
  self.fetch = async () => { throw Error('Offline voice worker'); };
  self.XMLHttpRequest = undefined;
  let engine, tokenize, phonemize, Tensor, RawAudio;
  const styles = new Map();
  async function load(files) {
    const module = name => URL.createObjectURL(new Blob([files[name]], { type: 'text/javascript' }));
    const library = module('transformers.min.js'), pronunciation = module('phonemizer.js');
    try {
      const runtime = await import(library);
      const { env, AutoTokenizer, StyleTextToSpeech2Model } = runtime;
      ({ Tensor, RawAudio } = runtime);
      ({ phonemize } = await import(pronunciation));
      const prefix = '/speech/kokoro/';
      Object.assign(env, {
        allowLocalModels: true, allowRemoteModels: false, localModelPath: '/speech/',
        useBrowserCache: false, useCustomCache: true,
        customCache: {
          async match(path) {
            const file = path.startsWith(prefix) && files[path.slice(prefix.length)];
            return file ? new Response(file) : undefined;
          },
          async put() {},
        },
      });
      Object.assign(env.backends.onnx.wasm, {
        numThreads: 1, proxy: false, wasmPaths: {},
        wasmBinary: new Uint8Array(await files['ort-wasm-simd-threaded.jsep.wasm'].arrayBuffer()),
      });
      tokenize = await AutoTokenizer.from_pretrained('kokoro', { local_files_only: true });
      engine = await StyleTextToSpeech2Model.from_pretrained('kokoro', {
        device: 'wasm', dtype: 'q8', local_files_only: true,
      });
      env.customCache = null;
      for (const [key, blob] of Object.entries(files)) {
        if (key.startsWith('voices/')) styles.set(key, new Float32Array(await blob.arrayBuffer()));
      }
    } finally {
      URL.revokeObjectURL(library);
      URL.revokeObjectURL(pronunciation);
    }
  }

  // Phonemizing a whole paragraph drops its punctuation. Keep the boundaries
  // so that a question has a different cadence from an ordinary statement.
  async function phones(text) {
    const spoken = text.replace(/[’‘]/g, "'").replace(/\bMr\./g, 'Mister').replace(/\bMrs\./g, 'Missus')
      .replace(/\bDr\./g, 'Doctor').replace(/\b(1[5-9])(\d\d)\b/g, (_, century, rest) =>
        century + (rest === '00' ? ' hundred' : rest[0] === '0' ? ' oh ' + rest[1] : ' ' + rest));
    const parts = spoken.split(/(\s*[,;:.!?"“”()…—]+\s*)/);
    for (let i = 0; i < parts.length; i += 2) {
      if (parts[i]) parts[i] = (await phonemize(parts[i], 'en-us')).join(' ');
    }
    return parts.join('').replace(/r/g, 'ɹ').replace(/ʲ/g, 'j').replace(/x/g, 'k').replace(/ɬ/g, 'l').trim();
  }

  async function render({ text, voice, speed, sampleRate }) {
    const { input_ids: input } = tokenize(await phones(text));
    // Kokoro v1 uses one vector per input length, excluding two boundary tokens.
    const count = input.dims.at(-1) - 2;
    if (count < 1 || count > 510) return null;
    const offset = Math.min(count, 509) * 256;
    const values = styles.get('voices/' + voice + '.bin').slice(offset, offset + 256);
    const { waveform } = await engine({ input_ids: input, style: new Tensor('float32', values, [1, 256]),
      speed: new Tensor('float32', [speed], [1]) });
    const audio = waveform.data, seconds = audio.length / sampleRate;
    if (seconds < .12 || seconds > 36) return null;
    let peak = 0;
    for (const value of audio) peak = Math.max(peak, Math.abs(value));
    if (!Number.isFinite(peak) || peak < .001) return null;
    if (peak > .98) for (let i = 0; i < audio.length; i++) audio[i] *= .98 / peak;
    // The model pads each piece with a few hundred milliseconds of quiet.
    // Leave room for soft consonants and a breath between rendered sentences.
    let first = 0, last = audio.length;
    while (first < last && Math.abs(audio[first]) < .002) first++;
    while (last > first && Math.abs(audio[last - 1]) < .002) last--;
    if (last - first < sampleRate * .08) return null;
    const voiced = audio.slice(Math.max(0, first - Math.round(.10 * sampleRate)),
      Math.min(audio.length, last + Math.round(.17 * sampleRate)));
    return { blob: new RawAudio(voiced, sampleRate).toBlob(), seconds: voiced.length / sampleRate };
  }

  self.onmessage = async ({ data }) => {
    try {
      if (data.files) { await load(data.files); self.postMessage({ ready: true }); }
      else self.postMessage(await render(data));
    } catch { self.postMessage({ error: true }); }
  };
}

let worker, idle;
let queue = Promise.resolve();
const pending = new Set();
// Session-only replay. A URL belongs to exactly one playback, so retain
// only the underlying audio and issue a fresh URL even on a repeat.
const replay = new Map();
let visit = 0;
export function clearNeuralReplay() {
  visit++;
  replay.clear();
}

function call(engine, data, signal) {
  return new Promise((resolve, reject) => {
    const fail = () => end(null, new Error('Local speech failed'));
    const abort = () => end(null, signal.reason);
    const timeout = setTimeout(fail, 60000);
    function end(value, error) {
      clearTimeout(timeout);
      signal.removeEventListener('abort', abort);
      engine.onmessage = engine.onmessageerror = engine.onerror = null;
      if (error) {
        engine.terminate();
        if (worker === engine) worker = null;
        reject(error);
      } else resolve(value);
    }
    engine.onmessage = ({ data }) => data?.error ? fail() : end(data);
    engine.onerror = event => { event.preventDefault(); fail(); };
    engine.onmessageerror = fail;
    signal.addEventListener('abort', abort, { once: true });
    if (signal.aborted) return abort();
    try { engine.postMessage(data); } catch { fail(); }
  });
}

async function start(signal, status, allowDownload) {
  if (worker) return;
  if (!supported()) throw Error('Local speech unavailable');
  const cache = await storage(), files = {};
  let bytes = 0;
  for (const asset of assets) {
    signal.throwIfAborted();
    status(allowDownload ? 'Opening voices · ' + Math.floor(bytes / 1e6) + ' of ' + downloadMB + ' MB…'
      : 'Reading saved voices…');
    files[asset.file] = await read(cache, asset, signal, allowDownload);
    bytes += asset.size;
  }
  signal.throwIfAborted();
  status('Starting voices…');
  const url = URL.createObjectURL(new Blob(['(', speechWorker.toString(), ')();'], { type: 'text/javascript' }));
  try {
    const engine = new Worker(url, { type: 'module' });
    await call(engine, { files }, signal);
    worker = engine;
  } finally { URL.revokeObjectURL(url); }
}

// Serial calls keep the WASM session and its memory bounded. Abort terminates
// synchronous generation too. Removal waits for any outstanding cache writes.
function run(signal, task) {
  signal?.throwIfAborted();
  clearTimeout(idle);
  const control = new AbortController();
  pending.add(control);
  const abort = () => control.abort();
  signal?.addEventListener('abort', abort, { once: true });
  const job = queue.then(async () => {
    control.signal.throwIfAborted();
    const result = await task(control.signal);
    control.signal.throwIfAborted();
    return result;
  }).finally(() => {
    signal?.removeEventListener('abort', abort);
    pending.delete(control);
    if ((worker || replay.size) && !pending.size) idle = setTimeout(() => releaseNeural(), 180000);
  });
  queue = job.catch(() => {});
  return job;
}

export async function prepareNeural({ allowDownload = false, signal, status = () => {} } = {}) {
  return run(signal, active => start(active, status, allowDownload));
}

/** One voice, one short piece. Caller revokes the URL when finished. */
export async function renderNeural({ profile, delivery, emotion, text, signal } = {}) {
  signal?.throwIfAborted();
  if (!Object.hasOwn(voices, profile) || typeof text !== 'string' || text.length > 240 || !/[a-z0-9]/i.test(text)) return null;
  const rate = delivery === 'whisper' || emotion === 'sad' ? .92
    : delivery === 'shout' || delivery === 'yell' || emotion === 'surprise' ? 1.06 : 1;
  // Raise the register for the two younger roles, with slower generated
  // speech to keep the words clear. Time the mouth against the final rate.
  const sampleRate = profile === 'c1' ? 28800 : profile === 'c2' ? 29520 : 24000;
  const speed = rate * (profile === 'c1' ? .9 : profile === 'c2' ? .86 : 1);
  const voice = voices[profile], key = JSON.stringify([text, voice, speed, sampleRate]);
  const opened = visit;
  try {
    const result = await run(signal, async active => {
      if (opened !== visit) return null;
      if (replay.has(key)) return replay.get(key);
      await start(active, () => {}, false);
      if (opened !== visit) return null;
      return call(worker, { text, voice, speed, sampleRate }, active);
    });
    signal?.throwIfAborted();
    // A late first reading cannot repopulate a closed conversation.
    if (!result?.blob || opened !== visit) return null;
    const url = URL.createObjectURL(result.blob);
    replay.delete(key);
    replay.set(key, result);
    if (replay.size > 4) replay.delete(replay.keys().next().value);
    return { url, seconds: result.seconds };
  } catch (error) {
    if (error?.name === 'AbortError' || signal?.aborted) throw error;
    return null;
  }
}

export function releaseNeural(forget = false) {
  clearNeuralReplay();
  clearTimeout(idle);
  for (const control of pending) control.abort();
  const close = queue.then(async () => {
    worker?.terminate();
    worker = null;
    if (forget) await globalThis.caches?.delete(CACHE);
  });
  queue = close.catch(() => {});
  return close;
}
