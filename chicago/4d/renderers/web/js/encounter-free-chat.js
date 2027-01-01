// SPDX-License-Identifier: GPL-3.0-or-later
// A visit owns its short dialogue history and voice. Only the model weights
// can be reused by a different visitor. The generator has no game commands.
export function freeChat({ make, button, body, controls, more, input, send, who, actor, where,
  soundOn, volume, speech, voiceOffer, reducedMotion, player, paintSound, meter, show, extend, scripted, reachable }) {
  const key = button('ec-chat', 'Free chat', toggle);
  key.setAttribute('aria-pressed', 'false');
  const panel = make('div', 'ec-local');
  const info = make('div', 'ec-info');
  info.setAttribute('role', 'status');
  const actions = make('div', 'ec-setup');
  panel.append(info, actions);
  panel.hidden = true;
  body.prepend(panel);
  controls.insertBefore(key, more);
  const prompt = input.placeholder;
  const history = [];
  let mode = '', active = false, version = 0, pending, voice, lib, closed = false;
  let replayWhenReady = false;
  const visible = n => !closed && n === version;
  const describe = (line, ...buttons) => {
    panel.hidden = !line;
    info.textContent = line;
    actions.replaceChildren(...buttons);
    if (line) body.scrollTop = 0;
  };
  function interrupt() {
    ++version;
    replayWhenReady = false;
    pending?.abort();
    pending = null;
    voice?.stop();
    voice = null;
  }
  function select(enabled) {
    active = enabled;
    key.setAttribute('aria-pressed', String(active));
    key.textContent = active ? 'Free chat ✓' : 'Free chat';
    send.textContent = active ? 'Chat' : 'Ask';
    input.placeholder = active ? 'Ask in your own words…' : prompt;
  }
  function disable() {
    interrupt();
    player.stop();
    select(false);
    describe('');
    paintSound('done');
  }
  async function remove(model) {
    disable();
    const n = version;
    describe('Removing the local model…');
    try {
      await model.releaseModel(true);
      if (visible(n)) {
        mode = '';
        describe('Model removed from this browser.');
      }
    } catch {
      if (visible(n)) describe('Couldn’t clear the model. Check your browser’s site data.');
    }
  }
  const notice = 'Free chat is on · AI replies can be wrong';
  function ready() {
    mode = mode === 'native' ? mode : 'cached';
    select(true);
    // Offer speech before the first unrecorded line, without starting a
    // second download or taking focus away from the question field.
    const offer = voiceOffer?.();
    if (offer) describe(notice, offer);
    else describe(notice);
    input.focus({ preventScroll: true });
  }
  function loading(n, message) {
    if (visible(n)) describe(message, button('', 'Cancel', disable));
  }
  function unavailable() {
    disable();
    describe('Free chat couldn’t start here. You can still ask written questions or try again.',
      button('', 'Dismiss', () => describe('')));
  }
  async function prepare() {
    interrupt();
    const n = version;
    pending = new AbortController();
    try {
      await lib.model.prepareModel({ mode, signal: pending.signal, status: s => loading(n, s) });
      if (visible(n)) { pending = null; ready(); }
    } catch { if (visible(n)) unavailable(); }
  }
  async function toggle() {
    if (active || pending) { disable(); return; }
    player.stop();
    speech?.primeReply?.();
    paintSound('done');
    const n = ++version;
    loading(n, 'Checking this device…');
    try {
      if (!lib) {
        const [model, lines, audio] = await Promise.all([
          import('./encounter-model.js'), import('./encounter-improv.js'), import('./encounter-stream.js'),
        ]);
        if (!visible(n)) return;
        lib = { model, lines, audio };
      }
      const choice = await lib.model.modelOption();
      if (!visible(n)) return;
      mode = choice;
      if (mode === 'unavailable') { unavailable(); return; }
      if (mode === 'native' || mode === 'ready') { ready(); return; }
      if (mode === 'cached') { await prepare(); return; }
      describe('Free chat uses Qwen 2.5 on this device. Your questions stay here. AI replies can be wrong. The browser can save the download for later.',
        button('ec-get', 'Download · ' + lib.model.downloadMB + ' MB', prepare), button('', 'Cancel', disable));
    } catch { if (visible(n)) unavailable(); }
  }
  function beginVoice(n) {
    paintSound('waiting');
    voice = lib.audio.createReplyVoice({ who, actor, soundOn, volume, speech, visitor: where(), reducedMotion,
      onState: s => { if (visible(n)) paintSound(s); }, onLevel: level => { if (visible(n)) meter(level); } });
  }
  function replay(turn) {
    if (pending) {
      // A previous reply is still on screen while a new one is being
      // prepared. Only defer replay for a sentence already displayed.
      if (!voice) return;
      replayWhenReady = true;
      paintSound('waiting');
      return;
    }
    interrupt();
    player.stop();
    speech?.primeReply?.();
    beginVoice(version);
    for (const line of turn.lines) voice.push(line, lib.lines.improvTone(line));
    voice.finish();
  }
  async function generate(text) {
    const { lines, model } = lib;
    const messages = lines.improvMessages(who, history, text);
    if (!messages.length) { scripted(text); return; }
    interrupt();
    player.stop();
    speech?.primeReply?.();
    const n = version;
    const controller = pending = new AbortController();
    const { signal } = controller;
    let raw = '', spoken = '', turn;
    const status = label => {
      if (visible(n) && !turn) describe(label, button('', 'Cancel', () => { interrupt(); describe(notice); paintSound('done'); }));
    };
    status('Thinking…');
    paintSound('done');
    function accept() {
      if (!visible(n) || signal.aborted || !reachable()) return;
      const safe = lines.improvSentence(raw, who);
      if (!safe || !safe.startsWith(spoken)) return;
      const sentence = safe.slice(spoken.length).trim();
      if (!sentence) return;
      const tone = lines.improvTone(sentence);
      if (!turn) {
        describe(notice);
        turn = { intent: 'improv', text: safe, lines: [sentence], effects: [], ...tone };
        show(turn, text);
        beginVoice(n);
      } else {
        turn.text = safe;
        turn.lines.push(sentence);
        extend(sentence);
      }
      spoken = safe;
      voice.push(sentence, tone);
    }
    const timer = setTimeout(() => controller.abort(), 90000);
    const run = prompt => model.modelReply(prompt, { mode: mode === 'native' ? 'native' : 'cached', signal, status, onText(delta) {
      if (!visible(n) || signal.aborted) return;
      raw += delta;
      if (/[.?!]/.test(delta)) accept();
      if (turn?.lines.length >= 2 || raw.length > 540) controller.abort();
    } });
    try {
      await run(messages);
      accept();
      // If a small model rambled or wandered out of period, give it one
      // shorter attempt under the same constraints. Never replay a partial line.
      if (!turn && visible(n) && !signal.aborted && mode !== 'native') {
        raw = '';
        const system = messages[0];
        await run([{ ...system, content: system.content + ' Give one simple reply of fewer than twelve words. No names or numbers.' },
          ...messages.slice(1)]);
        accept();
      }
    } catch { /* Retain an already spoken sentence if inference stops midway. */ }
    finally { clearTimeout(timer); }
    if (!visible(n)) return;
    pending = null;
    if (!turn) {
      scripted(text);
      describe('Using a written answer for this question. Free chat is still on.');
      return;
    }
    if (replayWhenReady) replay(turn);
    else voice.finish();
    history.push({ role: 'user', content: text }, { role: 'assistant', content: spoken });
    if (history.length > 4) history.splice(0, 2);
  }
  return {
    submit(text) {
      if (!active) return false;
      void generate(text);
      return true;
    },
    get active() { return active; },
    get busy() { return !!pending; },
    setYoung(young) { key.hidden = young; if (young && active) disable(); },
    settings(target) {
      // Offer removal even after an interrupted download or on a later
      // visit. No need to reload a half-gigabyte model just to clear it.
      const n = version;
      void import('./encounter-model.js').then(async model => {
        if (await model.hasModelFiles() && visible(n) && !target.hidden && !target.querySelector('.ec-remove')) {
          const clear = button('ec-remove', 'Remove downloaded model', () => {
            clear.remove();
            void remove(model);
          });
          target.append(clear);
        }
      }).catch(() => {});
    },
    scripted() { interrupt(); history.length = 0; describe(active ? notice : ''); },
    stop() { interrupt(); describe(active ? notice : ''); },
    replay,
    close() { closed = true; interrupt(); history.length = 0; },
  };
}
