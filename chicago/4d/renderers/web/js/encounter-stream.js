// SPDX-License-Identifier: GPL-3.0-or-later
// Speech for newly written replies. Never consult a recording catalogue,
// render service or default voice. Only an installed English reader may speak.
import { deviceMouth, deviceReader, encounterVoice, speechPieces } from './encounter-voices.js';
import { beginPerformance, canPerform } from './human-performance.js';

// SpeechSynthesis.cancel() acts on the whole window. Keep the backlog here,
// submit just one utterance at a time and never take over a busy reader.
let owner = null;

/** Push each complete sentence once, as soon as the text player displays it.
 * finish() drains the remaining speech. stop() invalidates even a pending
 * voice lookup. A replay or replacement starts a fresh queue.
 * onState reports speaking once, then done, or caption if sound is unavailable.
 * An explicit stop is silent so a late event cannot repaint the next reply. */
export function createReplyVoice({ who, actor, soundOn = () => true, volume = () => 1,
  onState = () => {}, onLevel = () => {}, visitor, reducedMotion = false }) {
  owner?.();
  owner = stop;
  const controller = new AbortController(), doc = globalThis.document;
  const pending = [];
  let current = null, sealed = false, closed = false, spoken = false;
  // Bind to this card now, before the asynchronous voice lookup. A stale
  // reply must not borrow the rig of a new card that opened in the meantime.
  let acting = actor?.conversation?.active ? actor.conversation : null;
  let reader, ownActing = false, timer, next;
  const level = () => Math.min(1, Math.max(0, Number(typeof volume === 'function' ? volume() : volume) || 0));
  const visible = () => !doc?.hidden && doc?.visibilityState !== 'hidden';
  function available() {
    return !closed && visible() && soundOn() && level() > 0 && canPerform(actor)
      && (!current || performance.now() < current.deadline)
      && (acting ? acting.active && actor.conversation === acting : !actor.conversation?.active);
  }
  function quiet(part) {
    if (part?.start == null) return;
    if (!actor.disposed && actor.conversation === acting) {
      actor.actions?.setTalk?.(false);
      actor.actions?.mouth?.hush?.();
      acting.listen();
    }
    onLevel(0);
  }
  function close(state) {
    if (closed) return;
    closed = true;
    const part = current;
    current = null;
    pending.length = 0;
    controller.abort();
    clearInterval(timer);
    clearTimeout(next);
    doc?.removeEventListener('visibilitychange', visibility);
    globalThis.removeEventListener?.('pagehide', stop);
    if (owner === stop) {
      owner = null;
      if (part?.submitted) {
        try { part.synth.cancel(); } catch { /* The platform has already released speech. */ }
      }
    }
    quiet(part);
    if (ownActing) acting.end();
    if (state) onState(state);
  }
  function stop() { close(); }
  function visibility() { if (!visible()) close('caption'); }
  function tick() {
    const part = current;
    if (!available()) { close('caption'); return; }
    if (part?.start == null) return;
    const time = (performance.now() - part.start) / 1000;
    const { level } = part.mouth.drive(actor.actions?.mouth, time);
    acting.sync({ time, duration: part.mouth.duration, level });
    if (!reducedMotion) onLevel(level ?? 0);
  }
  async function pump() {
    if (closed || current) return;
    if (!pending.length) { if (sealed) close('done'); return; }
    const part = current = pending.shift();
    part.deadline = performance.now() + 6000;
    try {
      if (!available()) return close('caption');
      const { text, casting, gesture } = part;
      const selected = await deviceReader({ ...casting, reader }, controller.signal);
      if (current !== part) return;
      const synth = globalThis.speechSynthesis;
      if (!available() || selected?.localService !== true || !synth || synth.speaking || synth.pending || synth.paused) {
        return close('caption');
      }
      reader = selected;
      const u = part.utterance = new SpeechSynthesisUtterance(text);
      u.voice = reader;
      if (u.voice?.localService !== true) return close('caption');
      u.lang = reader.lang;
      u.pitch = casting.pitch;
      u.rate = casting.rate;
      u.volume = Math.min(1, .85 * level() * casting.gain);
      const mouth = part.mouth = deviceMouth(text, casting.rate);
      u.onstart = () => {
        if (current !== part || part.start != null) return;
        if (!available()) return close('caption');
        part.start = performance.now();
        part.deadline = part.start + 6000 + 2200 * mouth.duration;
        if (!acting) {
          acting = beginPerformance(actor, { reducedMotion, visitor });
          ownActing = true;
        }
        actor.actions?.setTalk?.(true);
        acting.speak({ text, emotion: casting.emotion, delivery: casting.delivery, gesture, duration: mouth.duration, voiced: true });
        if (!spoken) { spoken = true; onState('speaking'); }
      };
      u.onboundary = event => {
        if (current === part && part.start != null) mouth.anchor(event.charIndex, (performance.now() - part.start) / 1000);
      };
      u.onerror = () => {
        if (current !== part) return;
        part.submitted = false;
        close('caption');
      };
      u.onend = () => {
        if (current !== part) return;
        part.submitted = false;
        if (part.start == null || !available()) return close('caption');
        current = null;
        quiet(part);
        // Allow the engine to clear its speaking flag before the next line.
        next = setTimeout(pump, 0);
      };
      part.synth = synth;
      part.submitted = true;
      synth.speak(u);
    } catch {
      if (current === part) {
        part.submitted = false;
        close('caption');
      }
    }
  }
  function push(text, tone = 'neutral') {
    if (closed || sealed || typeof text !== 'string' || !text.trim()) return;
    const direction = typeof tone === 'string' ? { emotion: tone, delivery: tone } : tone ?? {};
    const casting = encounterVoice(who.personId, { ...who, actor, delivery: direction.delivery, emotion: direction.emotion });
    // Never supply markup to a reader that might interpret SSML commands.
    if (!available() || /[<>]/.test(text) || (casting.toddler && !(who.child && text.length <= 48))) return close('caption');
    if (!timer) {
      doc?.addEventListener('visibilitychange', visibility);
      globalThis.addEventListener?.('pagehide', stop);
      timer = setInterval(tick, 32);
    }
    for (const piece of speechPieces(text.trim())) pending.push({ text: piece, casting, gesture: direction.gesture });
    void pump();
  }
  function finish() { sealed = true; void pump(); }
  return { push, finish, stop };
}
