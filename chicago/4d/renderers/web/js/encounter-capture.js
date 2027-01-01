// SPDX-License-Identifier: GPL-3.0-or-later
// One deliberate question at a time. Never use a network recognizer.
// With browser recognition, require both an installed English pack and
// positive confirmation that this particular session will run locally.
const language = 'en-US';
const duration = 15;
const failure = name => new DOMException(name, name);

export async function localRecognizer(host = globalThis) {
  const engine = host.SpeechRecognition ?? host.webkitSpeechRecognition;
  if (!engine?.prototype || !('processLocally' in engine.prototype) || !engine.available) return null;
  try {
    const result = await engine.available({ langs: [language], processLocally: true });
    return result === 'available' ? engine : null;
  } catch { return null; }
}

export function nativeQuestion(Engine, { signal, listening, interim }) {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const rec = new Engine();
    rec.processLocally = true;
    if (rec.processLocally !== true) throw failure('NotSupportedError');
    rec.lang = language;
    rec.continuous = false;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    let settled = false, answer = '', timer;
    function finish(error) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal.removeEventListener('abort', cancel);
      rec.onresult = rec.onstart = rec.onend = rec.onerror = null;
      try { rec.abort(); } catch { /* Already stopped. */ }
      if (error) reject(error);
      else if (answer) resolve(answer);
      else reject(failure('NoSpeech'));
    }
    const cancel = () => finish(signal.reason);
    function stop() {
      if (settled) return;
      clearTimeout(timer);
      timer = setTimeout(() => finish(), 2400);
      try { rec.stop(); } catch { finish(); }
    }
    rec.onstart = () => {
      clearTimeout(timer);
      timer = setTimeout(stop, duration * 1000);
      listening(stop);
    };
    rec.onresult = event => {
      let preview = '';
      for (const result of Array.from(event.results)) {
        if (!result[0]) continue;
        if (result.isFinal) answer += ' ' + result[0].transcript;
        else preview += result[0].transcript;
      }
      answer = answer.trim();
      if (answer) finish();
      else interim(preview);
    };
    rec.onerror = event => finish(failure(
      event.error === 'not-allowed' ? 'NotAllowedError'
        : event.error === 'no-speech' ? 'NoSpeech' : 'NotSupportedError'));
    rec.onend = () => finish();
    signal.addEventListener('abort', cancel, { once: true });
    timer = setTimeout(() => finish(failure('TimeoutError')), 30000);
    try { rec.start(); } catch (error) { finish(error); }
  });
}

// Detect an utterance and keep a little room around both ends. Bound by
// sample count as well as by wall time even if the page misses a timer.
export function utterance(rate) {
  const buffer = new Float32Array(duration * rate);
  let cursor = 0, start = -1, last = 0, voiced = 0, noise = .002;
  return {
    add(block) {
      const count = Math.min(buffer.length - cursor, block.length);
      if (!count) return { done: true, level: 0 };
      let energy = 0;
      for (let i = 0; i < count; ++i) {
        const value = Number.isFinite(block[i]) ? block[i] : 0;
        energy += value * value;
        buffer[cursor + i] = value;
      }
      const rms = Math.sqrt(energy / count);
      if (rms > Math.max(.007, noise * 3)) {
        if (start < 0) start = cursor;
        last = cursor + count;
        voiced += count;
      } else {
        noise = noise * .9 + rms * .1;
      }
      cursor += count;
      if (voiced < rate * .12 && cursor - last > rate * .4) {
        start = -1;
        voiced = 0;
      }
      const done = cursor === buffer.length || (start < 0 ? cursor >= rate * 7 : cursor - last >= rate * 1.05);
      return { done, level: Math.min(1, rms * 9) };
    },
    take() {
      if (start < 0 || voiced < rate * .12) throw failure('NoSpeech');
      const from = Math.max(0, start - Math.round(rate * .35));
      const end = Math.min(cursor, last + Math.round(rate * .25));
      // Convert from the device clock to 16 kHz. Average over each sample
      // interval, including fractional edges at e.g. 44.1 kHz.
      const step = rate / 16000;
      const data = new Float32Array(Math.floor((end - from) * 16000 / rate));
      for (let i = 0; i < data.length; ++i) {
        const a = from + i * step, b = Math.min(end, from + (i + 1) * step);
        let total = 0;
        for (let j = Math.floor(a); j < b; ++j) {
          total += buffer[j] * (Math.min(j + 1, b) - Math.max(j, a));
        }
        data[i] = total / step;
      }
      return data;
    },
    clear() { buffer.fill(0); },
  };
}

export function canCapture(host = globalThis) {
  return !!(host.isSecureContext && host.navigator?.mediaDevices?.getUserMedia &&
    host.AudioContext && host.AudioWorkletNode);
}

// This function also runs when disconnected. Do not fetch a script
// after the visitor has granted access to their microphone.
function microphoneProcessor() {
  // Loaded only by the microphone AudioContext. Batch mono samples so the
  // graphics thread receives about 20 messages/s. The output stays silent.
  class StreetMicrophone extends AudioWorkletProcessor {
    constructor() {
      super();
      this.buffer = new Float32Array(2048);
      this.used = 0;
    }
    process(inputs) {
      const channel = inputs[0]?.[0];
      if (!channel) return true;
      for (const sample of channel) {
        this.buffer[this.used++] = sample;
        if (this.used === this.buffer.length) {
          this.port.postMessage(this.buffer, [this.buffer.buffer]);
          this.buffer = new Float32Array(2048);
          this.used = 0;
        }
      }
      return true;
    }
  }
  registerProcessor('street-microphone', StreetMicrophone);
}

async function installProcessor(ctx) {
  const url = URL.createObjectURL(new Blob(['(', microphoneProcessor.toString(), ')();'], { type: 'text/javascript' }));
  try { await ctx.audioWorklet.addModule(url); }
  finally { URL.revokeObjectURL(url); }
}

export function recordedQuestion({ signal, listening, meter }, host = globalThis) {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const ctx = new host.AudioContext();
    let stream, node, source, phrase, timer, closed = false;
    const stopTracks = media => media?.getTracks().forEach(track => track.stop());
    function finish(error) {
      if (closed) return;
      closed = true;
      clearTimeout(timer);
      signal.removeEventListener('abort', cancel);
      stopTracks(stream);
      if (node) {
        node.port.onmessage = null;
        node.port.close();
        node.disconnect();
      }
      source?.disconnect();
      void ctx.close().catch(() => {});
      try {
        if (error) reject(error);
        else resolve(phrase.take());
      } catch (e) { reject(e); }
      finally { phrase?.clear(); }
    }
    const cancel = () => finish(signal.reason);
    signal.addEventListener('abort', cancel, { once: true });
    timer = setTimeout(() => finish(failure('TimeoutError')), 30000);
    // Start the context within the gesture. If permission is granted
    // after the card closes, stop the late stream without reading it.
    async function begin() {
      const access = host.navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: false,
      }).then(media => {
        if (closed) { stopTracks(media); return; }
        stream = media;
        for (const track of media.getTracks()) {
          track.addEventListener('ended', () => finish(failure('NotReadableError')), { once: true });
        }
      });
      await Promise.all([access, ctx.resume(), installProcessor(ctx)]);
      if (closed) return;
      phrase = utterance(ctx.sampleRate);
      node = new host.AudioWorkletNode(ctx, 'street-microphone', { channelCountMode: 'explicit', channelCount: 1 });
      source = ctx.createMediaStreamSource(stream);
      node.port.onmessage = ({ data }) => {
        if (closed) return;
        const { done, level } = phrase.add(data);
        meter(level);
        if (done) finish();
      };
      node.onprocessorerror = () => finish(failure('NotReadableError'));
      source.connect(node);
      node.connect(ctx.destination);
      clearTimeout(timer);
      timer = setTimeout(() => finish(), duration * 1000);
      listening(() => finish());
    }
    void begin().catch(finish);
  });
}
