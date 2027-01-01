// SPDX-License-Identifier: GPL-3.0-or-later
// The visitor explicitly starts each turn. Neither the voice lab nor the
// speech synthesizer receives raw input. Only a final question can be sent.
import { canCapture, localRecognizer, nativeQuestion, recordedQuestion } from './encounter-capture.js';

export function microphone({ make, button, form, input, reachable, interrupt, submit, reducedMotion,
  host = globalThis, load = () => import('./encounter-asr.js') }) {
  const panel = make('div', 'ec-listener');
  const line = make('div', 'ec-heard');
  const controls = make('div', 'ec-mic-tools');
  line.setAttribute('role', 'status');
  panel.append(line, controls);
  panel.hidden = true;
  const key = button('ec-mic', '', press);
  const label = make('span', 'ec-mic-label', 'Speak');
  key.replaceChildren(make('span', 'ec-mic-icon'), label);
  form.insertBefore(key, input);
  let active = null, finish, closed = false, skipNative = false;

  function paint(mode) {
    const live = mode === 'live';
    label.textContent = live ? 'Finish' : 'Speak';
    key.title = live ? 'Finish and send' : 'Speak a question on this device';
    key.setAttribute('aria-label', key.title);
    key.setAttribute('aria-pressed', String(live));
    key.disabled = mode === 'busy';
    if (!live) key.style.removeProperty('--ec-input');
  }
  paint('idle');
  function info(message, ...buttons) {
    line.textContent = message;
    controls.replaceChildren(...buttons);
    panel.hidden = !message;
  }
  function cancel() {
    const previous = active;
    active = finish = null;
    previous?.abort();
    paint('idle');
    info('');
  }
  function session() {
    cancel();
    interrupt();
    const controller = active = new AbortController();
    paint('busy');
    const valid = () => !closed && active === controller && !controller.signal.aborted;
    const status = text => {
      if (valid()) info(text, button('', 'Cancel', cancel));
    };
    return { signal: controller.signal, valid, status };
  }
  function explain(message) {
    cancel();
    info(message, button('', 'Dismiss', cancel));
  }
  async function prepare(engine) {
    if (closed || !reachable()) return;
    const { valid, status, signal } = session();
    status('Getting speech recognition ready…');
    try {
      await engine.prepareAsr({ signal, status, allowDownload: true });
      if (!valid()) return;
      explain('Ready. Tap Speak and ask one question. Pause to send.');
      key.focus({ preventScroll: true });
    } catch {
      if (valid()) explain('Couldn’t load speech recognition. Check your connection or type your question.');
    }
  }
  async function press() {
    if (closed || !reachable()) return;
    if (finish) {
      const stop = finish;
      finish = null;
      paint('busy');
      stop();
      return;
    }
    if (active) return;
    if (input.value.trim()) {
      explain('Send or clear the text in the box before speaking.');
      input.focus();
      return;
    }
    const { valid, status, signal } = session();
    const listening = stop => {
      if (!valid()) return;
      finish = stop;
      paint('live');
      status('Listening on this device. Pause to send.');
    };
    const meter = level => {
      if (!reducedMotion && valid()) key.style.setProperty('--ec-input', Math.round(level * 100) + '%');
    };
    status('Checking this device…');
    let native = false, audio;
    try {
      const recognition = !skipNative && host.isSecureContext && await localRecognizer(host);
      if (!valid()) return;
      let text;
      if (recognition) {
        native = true;
        status('Allow microphone access to speak.');
        text = await nativeQuestion(recognition, { signal, listening,
          interim: value => { if (valid() && value) line.textContent = value; } });
      } else {
        if (!canCapture(host)) return explain('Microphone unavailable here. You can still type a question.');
        const engine = await load();
        if (!valid()) return;
        const mode = await engine.asrOption();
        if (!valid()) return;
        if (mode === 'unavailable') return explain('Speech recognition isn’t supported here. Type your question instead.');
        if (mode === 'download') {
          cancel();
          info('Speak in English with Whisper Tiny. Audio stays on this device. The browser can save the download for later.',
            button('ec-get-mic', 'Download · ' + engine.downloadMB + ' MB', () => prepare(engine)),
            button('', 'Cancel', cancel));
          return;
        }
        if (!reachable()) return cancel();
        status('Allow microphone access to speak.');
        audio = await recordedQuestion({ signal, listening, meter }, host);
        if (!valid()) return;
        finish = null;
        paint('busy');
        status('Listening back…');
        text = await engine.transcribe(audio, { signal, status });
      }
      if (!valid()) return;
      if (!reachable() || input.value.trim()) return cancel();
      const question = String(text ?? '').replace(/\s+/g, ' ').trim();
      if (!/\p{L}/u.test(question) || /^[\[({].*[\])}]$/.test(question)) {
        return explain('I didn’t catch that. Try speaking again.');
      }
      if (question.length > input.maxLength) return explain('That was long. Try a shorter question.');
      cancel();
      submit(question);
    } catch (error) {
      if (!valid()) return;
      if (error?.name === 'NotAllowedError' || error?.name === 'SecurityError') {
        explain('Microphone access is off. Allow it in your browser settings or type your question.');
      } else if (error?.name === 'NoSpeech') {
        explain('I didn’t catch that. Tap Speak to try again.');
      } else if (native) {
        skipNative = true;
        explain('The built-in recognizer couldn’t start. Tap Speak to try local dictation.');
      } else {
        explain('Couldn’t hear you. Check your microphone, try again or type a question.');
      }
    } finally {
      audio?.fill(0);
    }
  }

  return {
    panel, key, cancel,
    close() { closed = true; cancel(); },
    settings(target) {
      void load().then(async engine => {
        if (!await engine.hasAsrFiles() || closed || target.hidden || target.querySelector('.ec-forget-mic')) return;
        const remove = button('ec-forget-mic', 'Remove speech recognition download', async () => {
          remove.remove();
          const { valid, status } = session();
          status('Removing speech recognition…');
          try {
            await engine.releaseAsr(true);
            if (valid()) explain('Speech recognition download removed.');
          } catch {
            if (valid()) explain('Couldn’t remove the download. Check this browser’s site data.');
          }
        });
        target.append(remove);
      }).catch(() => {});
    },
  };
}
