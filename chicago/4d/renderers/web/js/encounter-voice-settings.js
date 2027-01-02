// SPDX-License-Identifier: GPL-3.0-or-later
// One choice for the whole cast. Downloading, switching and removal are
// explicit actions. A late download must never replay a different reply.
import { naturalVoiceEnabled, useNaturalVoice } from './encounter-reader.js';

export function voiceSettings({ make, button, body, answer, audio, interrupt, replay, reachable,
  load = () => import('./encounter-neural.js') }) {
  const panel = make('div', 'ec-local ec-voice-setup');
  const info = make('div', '');
  info.setAttribute('role', 'status');
  const controls = make('div', 'ec-setup');
  panel.append(info, controls);
  panel.hidden = true;
  body.insertBefore(panel, answer);
  let controller, closed = false;
  function reset() {
    controller?.abort();
    controller = null;
    panel.hidden = true;
    controls.replaceChildren();
  }
  function dismiss() {
    reset();
    audio.focus({ preventScroll: true });
  }
  const cancel = button('', 'Cancel', dismiss);
  function show(text, ...buttons) {
    info.textContent = text;
    panel.hidden = false;
    if (buttons.length === 1 && buttons[0] === cancel && controls.firstElementChild === cancel) return;
    controls.replaceChildren(...buttons);
    body.scrollTop = 0;
    buttons[0]?.focus({ preventScroll: true });
  }
  function message(text) { show(text, button('', 'Done', dismiss)); }
  async function open() {
    if (closed || !reachable()) return;
    reset();
    interrupt();
    const { signal } = controller = new AbortController();
    const valid = () => !closed && !signal.aborted && reachable();
    show('Checking saved voices…', cancel);
    try {
      const engine = await load();
      const mode = await engine.neuralOption();
      const saved = await engine.hasNeuralFiles();
      if (!valid()) return;
      const downloading = mode === 'download';
      const on = naturalVoiceEnabled();
      async function enable() {
        if (!valid()) return;
        show('Preparing natural voices…', cancel);
        try {
          await engine.prepareNeural({ signal, allowDownload: downloading,
            status(text) { if (valid()) show(text, cancel); } });
          if (!valid()) return;
          useNaturalVoice(true);
          dismiss();
          replay();
        } catch {
          if (valid()) show('Couldn’t open the voices. Check your connection or storage and try again.',
            button('', 'Retry', open), button('', 'Dismiss', dismiss));
        }
      }
      async function disable(forget) {
        if (!valid()) return;
        useNaturalVoice(false);
        show('Closing voices…');
        try {
          await engine.releaseNeural(forget);
          if (valid()) message(forget ? 'Natural voices removed. Recordings are still available.' : 'Using recordings. Other replies have captions.');
        } catch {
          if (valid()) message('Voices off. Check this browser’s site data to clear saved files.');
        }
      }
      let text = 'Use one browser voice for all their replies, including Free chat. It replaces the recorded performer. Speech stays on this device.';
      const choices = [];
      if (mode === 'unavailable') text = 'Natural voices need a supported browser and a secure connection.';
      else if (downloading) {
        text += ' The browser can save the files.';
        choices.push(button('ec-get-voice', 'Download · ' + engine.downloadMB + ' MB', enable));
      } else if (on) {
        text = 'Natural voices are on. Switch back to hear original recordings where available. Other replies have captions.';
        choices.push(button('ec-get-voice', 'Replay', enable));
      } else choices.push(button('ec-get-voice', 'Use saved voices', enable));
      if (on) choices.push(button('ec-recordings', 'Recordings only', () => disable(false)));
      if (saved) choices.push(button('ec-clear-voices', 'Remove voices', () => disable(true)));
      show(text, ...choices, cancel);
    } catch {
      if (valid()) message('Voices unavailable here. You can still read the reply.');
    }
  }
  return {
    open, reset,
    settings(target) {
      target.append(button('ec-voices', 'Natural voices' + (naturalVoiceEnabled() ? ' ✓' : ''), open));
    },
    close() { closed = true; reset(); },
  };
}
