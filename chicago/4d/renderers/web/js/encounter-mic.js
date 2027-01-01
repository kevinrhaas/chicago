// SPDX-License-Identifier: GPL-3.0-or-later
// Speak takes one question. A visitor can also opt into a short exchange.
// Each turn has a fresh microphone lease. A caption cannot restart capture.
import { canCapture, localRecognizer, nativeQuestion, recordedQuestion } from './encounter-capture.js';

export function microphone({ make, button, form, input, reachable, interrupt, submit, reducedMotion,
  attend = () => {}, soundOn = () => false, enable, fold = () => {},
  host = globalThis, load = () => import('./encounter-asr.js') }) {
  const panel = make('div', 'ec-listener');
  const line = make('div', 'ec-heard');
  const controls = make('div', 'ec-mic-tools');
  line.setAttribute('role', 'status');
  panel.append(line, controls);
  panel.hidden = true;
  const key = button('ec-mic', '', () => press(false));
  const label = make('span', 'ec-mic-label', 'Speak');
  key.replaceChildren(make('span', 'ec-mic-icon'), label);
  form.insertBefore(key, input);
  let active = null, finish, closed = false, skipNative = false;
  const limit = 5;
  let cycle, timer;
  const end = button('ec-stop-talk', 'Stop listening', cancel);
  const present = () => !closed && !host.document?.hidden && reachable() && !input.value.trim();
  const canListen = () => present() && host.document?.hasFocus?.() !== false &&
    (!cycle || (soundOn() && !host.speechSynthesis?.speaking && !host.speechSynthesis?.pending &&
      (!cycle.deadline || Date.now() <= cycle.deadline)));

  function paint(mode) {
    const live = mode === 'live';
    label.textContent = live ? 'Finish' : 'Speak';
    key.title = live ? 'Finish and send' : 'Speak a question on this device';
    key.setAttribute('aria-label', key.title);
    key.setAttribute('aria-pressed', String(live));
    key.disabled = mode === 'busy';
    if (!live) key.style.removeProperty('--ec-input');
    attend(live ? 0 : null);
  }
  paint('idle');
  function info(message, ...buttons) {
    line.textContent = message;
    if (buttons.length !== 1 || buttons[0] !== controls.firstElementChild || controls.childElementCount !== 1)
      controls.replaceChildren(...buttons);
    panel.hidden = !message;
  }
  function release() {
    const previous = active;
    active = finish = null;
    previous?.abort();
    paint('idle');
    if (!cycle) info('');
  }
  function cancel() {
    clearTimeout(timer);
    cycle = null;
    release();
  }
  function progress(text) {
    if (!cycle) return info(text, button('', 'Cancel', cancel));
    const first = !end.isConnected;
    info(text, end);
    if (first) end.focus({ preventScroll: true });
  }
  // Only a complete audible reply can prompt a follow-up. Ignore the
  // initial "done" while a generator is preparing its first sentence.
  function voice(state) {
    const turn = cycle;
    if (!turn || turn.phase === 'asking') return;
    if (state === 'caption') return explain('Voice unavailable. Tap Speak for another question.');
    if (state === 'speaking' && turn.phase === 'reply') {
      turn.phase = 'playing';
      progress('Mic off · Listening again after this reply.');
    }
    if (state !== 'done' || turn.phase !== 'playing') return;
    turn.phase = 'pause';
    // A laptop can sleep through a timer. Never wake up and start a mic
    // from a reply that ended minutes ago.
    turn.deadline = Date.now() + 5000;
    clearTimeout(timer);
    // Give the output device time to drain the resident's final word.
    timer = setTimeout(() => {
      if (cycle !== turn) return;
      if (!canListen()) return cancel();
      turn.phase = 'asking';
      void press(true);
    }, 500);
  }
  function session() {
    release();
    interrupt();
    const controller = active = new AbortController();
    paint('busy');
    const valid = () => !closed && active === controller && !controller.signal.aborted;
    const status = text => {
      if (valid()) progress(text);
    };
    return { signal: controller.signal, valid, status };
  }
  function explain(message) {
    cancel();
    info(message, button('', 'Dismiss', cancel));
  }
  function offer() {
    cancel();
    fold();
    const start = button('ec-start-talk', soundOn() ? 'Start' : 'Enable sound & start', async () => {
      if (!present()) return cancel();
      cycle = { phase: 'asking', count: 0 };
      if (!soundOn()) {
        const { valid, status } = session();
        status('Enabling sound…');
        try { await enable?.(); } catch { /* Check actual audio availability below. */ }
        if (!valid()) return;
        if (!soundOn()) return explain('Enable sound first, or use Speak for one question.');
        release();
      }
      return press(true);
    });
    info('Ask up to ' + limit + ' questions. The mic reopens after each spoken reply. Say “stop listening” to end.',
      start, button('', 'Cancel', cancel));
    start.focus({ preventScroll: true });
  }
  async function prepare(engine, repeat) {
    if (closed || !reachable()) return;
    const { valid, status, signal } = session();
    status('Getting speech recognition ready…');
    try {
      await engine.prepareAsr({ signal, status, allowDownload: true });
      if (!valid()) return;
      if (repeat) return offer();
      explain('Ready. Tap Speak and ask one question. Pause to send.');
      key.focus({ preventScroll: true });
    } catch {
      if (valid()) explain('Couldn’t load speech recognition. Check your connection or type your question.');
    }
  }
  async function press(repeat) {
    if (closed || !reachable() || host.document?.hidden) return cancel();
    if (finish) {
      const stop = finish;
      finish = null;
      paint('busy');
      stop();
      return;
    }
    if (active || (cycle && !repeat)) return;
    if (input.value.trim()) {
      explain('Send or clear the text in the box before speaking.');
      input.focus();
      return;
    }
    const { valid, status, signal } = session();
    const listening = stop => {
      if (!valid()) return;
      if (!canListen()) return cancel();
      if (cycle) cycle.deadline = null;
      finish = stop;
      paint('live');
      status(cycle ? 'Listening · Question ' + (cycle.count + 1) + ' of ' + limit + '. Pause to send.'
        : 'Listening on this device. Pause to send.');
    };
    const meter = level => {
      if (!reducedMotion && valid()) {
        attend(level);
        key.style.setProperty('--ec-input', Math.round(level * 100) + '%');
      }
    };
    status('Checking this device…');
    let native = false, audio;
    try {
      const recognition = !skipNative && host.isSecureContext && await localRecognizer(host);
      if (!valid()) return;
      if (!canListen()) return cancel();
      let text;
      if (recognition) {
        native = true;
        status('Allow microphone access to speak.');
        text = await nativeQuestion(recognition, { signal, listening,
          interim: value => {
            if (!valid() || !value) return;
            attend(.25);
            line.textContent = value;
          } });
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
            button('ec-get-mic', 'Download · ' + engine.downloadMB + ' MB', () => prepare(engine, repeat)),
            button('', 'Cancel', cancel));
          return;
        }
        if (!canListen()) return cancel();
        status('Allow microphone access to speak.');
        audio = await recordedQuestion({ signal, listening, meter }, host);
        if (!valid()) return;
        finish = null;
        paint('busy');
        status('Listening back…');
        text = await engine.transcribe(audio, { signal, status });
      }
      if (!valid()) return;
      if (!present()) return cancel();
      const question = String(text ?? '').replace(/\s+/g, ' ').trim();
      if (!/\p{L}/u.test(question) || /^[\[({].*[\])}]$/.test(question)) {
        return explain('I didn’t catch that. Try speaking again.');
      }
      if (question.length > input.maxLength) return explain('That was long. Try a shorter question.');
      const command = question.toLowerCase().replace(/[^a-z]+/g, ' ').trim()
        .replace(/^please /, '').replace(/(?: (?:now|please))+$/, '');
      if (/^(?:stop listening|stop the microphone|turn off (?:the )?mic(?:rophone)?|end voice chat)$/.test(command)
        || (cycle && /^(?:stop|cancel|never ?mind)$/.test(command))) return cancel();
      if (cycle && ++cycle.count < limit) {
        release();
        cycle.phase = 'reply';
        paint('busy');
        progress('Mic off · Waiting for a reply.');
        timer = setTimeout(cancel, 90000);
      } else cancel();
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
    panel, key, cancel, voice,
    blur() { if (cycle || finish) cancel(); },
    close() { closed = true; cancel(); },
    settings(target) {
      target.append(button('ec-keep', 'Keep talking · up to ' + limit + ' questions', () => {
        if (input.value.trim()) return explain('Send or clear the text in the box before speaking.');
        offer();
      }));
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
