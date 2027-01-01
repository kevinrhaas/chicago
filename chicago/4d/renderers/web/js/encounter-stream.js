// SPDX-License-Identifier: GPL-3.0-or-later
// Free chat speaks only with the explicitly enabled in-browser model.
// Never pass generated text to a server, recording catalogue or OS reader.
import { deviceMouth, encounterVoice, naturalClip, naturalVoiceEnabled, speechPieces } from './encounter-voices.js';
import { beginPerformance, canPerform } from './human-performance.js';

let owner = null;

/** Push each screened sentence once. finish() drains the remaining speech.
 * Stop, replacement and interruption cancel the playing line and any pending
 * render. Only a completed audible answer may start another microphone turn. */
export function createReplyVoice({ who, actor, speech: street, soundOn = () => true, volume = () => 1,
  onState = () => {}, onLevel = () => {}, visitor, reducedMotion = false }) {
  owner?.();
  owner = stop;
  const controller = new AbortController(), doc = globalThis.document;
  const pending = [];
  let current = null, sealed = false, closed = false, spoken = false;
  // Bind to this card before the asynchronous render. A stale reply must
  // not borrow the rig of a new card that opened in the meantime.
  let acting = actor?.conversation?.active ? actor.conversation : null;
  let ownActing = false, timer;
  const level = () => Math.min(1, Math.max(0, Number(typeof volume === 'function' ? volume() : volume) || 0));
  const visible = () => !doc?.hidden && doc?.visibilityState !== 'hidden';
  function available() {
    return !closed && visible() && soundOn() && level() > 0 && canPerform(actor) && naturalVoiceEnabled()
      && (!current || performance.now() < current.deadline)
      && (acting ? acting.active && actor.conversation === acting : !actor.conversation?.active);
  }
  function quiet(part) {
    if (part?.media) {
      const audio = part.media;
      audio.onplaying = audio.onended = audio.onerror = null;
      audio.pause();
      audio.removeAttribute('src');
      part.output.release();
    }
    part?.clip?.release();
    if (!part?.started) return;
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
    doc?.removeEventListener('visibilitychange', visibility);
    globalThis.removeEventListener?.('pagehide', stop);
    if (owner === stop) owner = null;
    quiet(part);
    if (ownActing) acting.end();
    if (state) onState(state);
  }
  function stop() { close(); }
  function visibility() { if (!visible()) close('caption'); }
  function tick() {
    const part = current;
    if (!available()) { close('caption'); return; }
    if (!part?.started) return;
    const { media, casting, mouth, clip } = part;
    if (!part.output.place(casting.gain)) { close('caption'); return; }
    // Scale the estimated mouth shapes to the real waveform. A stalled or
    // buffering element must not race through the rest of the sentence.
    const time = media.currentTime;
    const speech = mouth.drive(actor.actions?.mouth, time * mouth.duration / clip.seconds);
    acting.sync({ time, duration: clip.seconds, level: speech.level });
    if (!reducedMotion) onLevel(speech.level ?? 0);
  }
  function prepare(part) {
    return part.ready ??= naturalClip(part.casting, part.text, controller.signal);
  }
  async function pump() {
    if (closed) return;
    if (current) {
      // Render at most one sentence ahead, only once playback has started.
      if (current.started && pending.length) prepare(pending[0]);
      return;
    }
    if (!pending.length) { if (sealed) close(spoken ? 'done' : 'caption'); return; }
    const part = current = pending.shift();
    part.deadline = performance.now() + 65000;
    const fail = () => { if (current === part) close('caption'); };
    try {
      if (!available()) return fail();
      const clip = part.clip = await prepare(part);
      if (current !== part) return;
      if (!clip || !available()) return fail();
      const { text, casting, gesture } = part;
      const output = part.output = street?.replyOutput(actor, fail);
      if (!output) return fail();
      const audio = part.media = output.media;
      if (!output.place(casting.gain, true)) return fail();
      part.deadline = performance.now() + 6000;
      audio.onplaying = () => {
        if (current !== part || part.started) return;
        if (!available()) return fail();
        part.started = true;
        part.deadline = performance.now() + 6000 + 2200 * clip.seconds;
        part.mouth = deviceMouth(text, casting.rate);
        if (!acting) {
          acting = beginPerformance(actor, { reducedMotion, visitor });
          ownActing = true;
        }
        actor.actions?.setTalk?.(true);
        acting.speak({ text, emotion: casting.emotion, delivery: casting.delivery, gesture, duration: clip.seconds, voiced: true });
        if (!spoken) { spoken = true; onState('speaking'); }
        void pump();
      };
      audio.onerror = fail;
      audio.onended = () => {
        if (current !== part) return;
        if (!part.started || !available()) return fail();
        current = null;
        quiet(part);
        void pump();
      };
      audio.src = clip.url;
      audio.preservesPitch = false;
      audio.playbackRate = casting.timbre;
      await audio.play();
    } catch { fail(); }
  }
  function push(text, tone = 'neutral') {
    if (closed || sealed || typeof text !== 'string' || !text.trim()) return;
    const direction = typeof tone === 'string' ? { emotion: tone, delivery: tone } : tone ?? {};
    const casting = encounterVoice(who.personId, { ...who, actor, delivery: direction.delivery, emotion: direction.emotion });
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
