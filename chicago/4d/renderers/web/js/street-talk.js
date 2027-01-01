// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * street-talk.js — T-3812: the people of the town say short things aloud as you pass them.
 *
 * The owner, 2026-11-27: "Let's do great fire plus street talk", after asking about "adding
 * voices background dialog for the people in 1904". A scene's lines are written in
 * docs/RESEARCH/street-talk-3812/<scene>.txt and built into data/narration/street/<scene>.json
 * (tools/build_street_talk.mjs), published as data/street/<scene>.json. Each line is one clip
 * in its voice, made by the narration workflow (tools/narrate_jaunts.mjs, voices.json `street`)
 * and found in the same narration index, keyed by its words and its voice (`streetKey`).
 *
 *   update(dt)          every frame: two people chatting near the visitor talk it over aloud
 *   greet(personId)     someone the visitor greeted answers (a greeting fit for the hour)
 *   state               { loaded, speaking, said, last, talk } for the harness
 *
 * Round 2 (the owner, 2026-11-28): "they deliver a line very loud and it's like it's directed at
 * me, I want to overhear their conversations and it should use the same distance algorithm for
 * close up far away and they should be conversations not just a one off line". Nobody now speaks
 * to the visitor unasked. Two people the day has standing together in a chat (human-days.js
 * `chats`) talk one of the scene's `conversations` for their two voices, turn by turn, each turn
 * from the speaker's own head, placed in space (an HRTF panner, as the street's other sounds) and
 * as loud as the street's other sounds at that distance: STREET.level × (1 − d / hear_m)^1.5, the
 * wheels' and hooves' falloff (hoof-contact-events.js TEAM_FALLOFF), so a chat is a murmur from
 * across the street and plain words beside it. While their chat is voiced the day keeps them at it
 * until the conversation ends (`voiceChat`), and the speaker's jaw follows the voice.
 *
 * Round 4 (the owner, 2026-11-29): "the overheard conversation as you walk down the street are a
 * little loud you can turn them down by like maybe 20-25 so that you hear them when you walk on
 * the sidewalk past them but harder nearly cant hear them from the street". A voice is now a
 * quarter quieter at the speaker's side (level 0.6 → 0.45), holds that level out to near_m (the
 * width of a walk, so passing them on it you hear them plainly), then falls away more steeply than
 * the wheels and hooves do: level × (1 − (d − near_m) / (hear_m − near_m))^2.5, silent from 11 m.
 * On Prairie Avenue a pair on the walk is 5-8 m from the roadway's middle, where they are now
 * 10-25 dB down from beside them (before, 3-5 dB), and gone across it. Captions follow, within 5 m.
 *
 * The owner, 2026-11-28 again: "make sure that the people who are chatting are standing together
 * and chatting and not walking around aimlessly". Two found at rest side by side who are not a
 * chat of the day's are stood still where they are and turned to each other first (human-days.js
 * `pairUp`: their work waits until the talk is over), or not voiced at all; a day's chat still
 * walking its last steps together is not yet talking; and a conversation stops the moment either
 * of the two sets off walking.
 *
 * Who answers a greeting: an adult of the scene's `people` (their voice, and where they come from), drawn
 * and out of doors within STREET.reach_m of the visitor, not a jaunt's host, and not one who
 * spoke in the last STREET.again_s. Nobody speaks over a jaunt's voice (`busy`), with sound or
 * Narration off (`speech().audible`). Ambient conversations still require recorded clips.
 * Interactive scenes can fill missing replies from a local pack or an installed voice.
 * Recorded speech goes through the Narration bus (its level and
 * mute), quieter with distance, and the speaker's jaw follows it (human-mouth.js `say`) as a
 * jaunt host's does, or their lips the sounds of the words where those are timed (T-4301, `lips`). A caption names who said what (`onCaption`), for anyone without sound.
 */
import { standInOf } from './stand-ins.js';
import { textKey, indexLocation, voiceLevel, silentWav, VOICE } from './narration.js';
import { wallsHeard } from './sound-walls.js';
import { createLipDriver } from './human-visemes.js';

export const STREET_SPEAKER = (voice) => `street:${voice}`;
/** The narration index key of a street line: its words' SHA-256 and its voice, so two voices
 *  may say the same words ("Good morning.") and each has its own recording. */
export const streetKey = (textSha, voice) => textSha && `${textSha}@street:${voice}`;
/** T-3553 (the owner, 2026-11-30: "voice answers and stories from everyone"): the clip of any
 *  words said by a speaker, a street voice (`street:<voice>[@variant]`) or a person with a voice
 *  of their own (their id). `streetKey(sha, v)` is `sayKey(sha, 'street:' + v)`. */
export const sayKey = (textSha, speaker) => textSha && `${textSha}@${speaker}`;
/** Whom a person's words are recorded as, best first: their own voice; else their variant of their
 *  kind's voice (an accent), then the kind's. Nobody the scene's street talk does not voice: []. */
export function speakersOf(doc, personId) {
  if (doc?.own?.includes?.(String(personId))) return [String(personId)];
  const who = personVoice(doc, personId);
  if (!who) return [];
  return who.variant ? [`street:${who.voice}@${who.variant}`, `street:${who.voice}`] : [`street:${who.voice}`];
}

export const STREET = Object.freeze({
  hear_m: 11,           // a chat further off than this is not heard at all (the roadway's far side)
  near_m: 1.5,          // within this, passing them on the walk, a voice is at its full level
  level: 0.45,          // an overheard voice at the speaker's side, under the Narration level
  falloff: 2.5,         // steeper than the wheels' and hooves' (TEAM_FALLOFF): a murmur from the roadway
  head_m: 1.55,         // where a voice comes from, above the speaker's feet
  look_s: 2,            // between looks for a chat to overhear
  turn_gap_s: [0.35, 0.9], // between one turn and the next
  caption_m: 5,         // near enough that the words are captioned
  pair_m: 2.2,          // two standing this near, out of doors, are taken to be talking together
  apart_m: 3.6,         // and once they stand further apart than this, they have stopped
  again_s: 300,         // before the same two are overheard again
  greet_level: 0.85,    // a greeting answered is said to you, a little louder
  paragraph_gap_s: 0.6, // between one paragraph of a story told to you and the next
});

export const timeOf = (hour) => (!Number.isFinite(hour) ? null : hour >= 5 && hour < 12 ? 'morning' : hour >= 12 && hour < 18 ? 'afternoon' : 'evening');

/** The lines this person may say now: their voice, kind, hour and season, and their origin
 *  where a line names one. Lines nobody has heard lately first. */
export function linesFor(doc, who, kind, { hour = null, season = null, heard = new Set() } = {}) {
  if (!doc || !who) return [];
  const t = timeOf(hour);
  const fit = doc.lines.filter((l) => l.voice === who.voice && l.kind === kind && (!l.time || !t || l.time === t)
    && (!l.season || !season || l.season === season) && (!l.origin || l.origin === who.origin));
  const fresh = fit.filter((l) => !heard.has(l.id));
  return fresh.length ? fresh : fit;
}

/** `people` row 'voice[/origin[/variant]]'. T-3553 (the owner, 2026-11-30: "different accents
 *  historically appropriate to the person"): `variant` is the accent of where they were born, or a
 *  kind's second voice (tools/build_street_talk.mjs variantOf); their lines are played from that
 *  recording (`<voice>@<variant>`) where it is made, else from the kind's own. */
export function personVoice(doc, personId) {
  // Kevin 2026-12-09: a figure of the crowd speaks in the voice of the teller standing in for it.
  const row = doc?.people?.[personId] ?? standInOf(doc?.stand_ins, personId);
  if (!row) return null;
  const [voice, origin = null, variant = null] = String(row).split('/');
  return variant ? { voice, origin: origin || null, variant } : { voice, origin: origin || null };
}
/** Kevin 2026-12-07 (Greet on Charles Nelson said nothing): someone with a voice of their own
 *  (`own`, the Glessner household) greets with their kind's greetings (`own_greet`), said in their
 *  own voice (`own`: whose recordings, sayKey(sha, id)). Never for a conversation. */
export function ownGreeter(doc, personId) {
  const row = doc?.own_greet?.[personId];
  if (!row) return null;
  const [voice, origin = null] = String(row).split('/');
  return { voice, origin: origin || null, own: String(personId) };
}

/** How loud a voice is at `d` metres: full beside them (near_m), then falling away, silent from hear_m. */
export function gainAt(d, level = STREET.level) {
  if (!Number.isFinite(d)) return 0;
  const { near_m, hear_m, falloff } = STREET;
  return d >= hear_m ? 0 : level * (1 - Math.max(0, d - near_m) / (hear_m - near_m)) ** falloff;
}

/** The conversation two voices may have now (in either order), and who of the two is A.
 *  Two of one voice: the one whose id sorts first is A (the other speaks in the other voice). */
export function talksFor(doc, [p, q], { hour = null, season = null, heard = new Set() } = {}) {
  if (!doc?.conversations || !p?.who || !q?.who) return [];
  const t = timeOf(hour), out = [];
  for (const c of doc.conversations) {
    if ((c.time && t && c.time !== t) || (c.season && season && c.season !== season)) continue;
    const same = p.who.voice === q.who.voice;
    if (same ? c.a === c.b && c.a === p.who.voice
      : c.a === p.who.voice && c.b === q.who.voice) out.push({ talk: c, a: same && String(q.id) < String(p.id) ? 1 : 0 });
    else if (!same && c.a === q.who.voice && c.b === p.who.voice) out.push({ talk: c, a: 1 });
  }
  const fresh = out.filter((x) => !heard.has(x.talk.id));
  return fresh.length ? fresh : out;
}

export function createStreetTalk({ scene, base, fetcher = globalThis.fetch?.bind(globalThis), humans = null,
  interactive = false, library = true, voicePack = null, synthesize = null,
  days = null, visitor = () => null, ear = () => null, hour = () => null, season = () => null, speech = () => null,
  busy = () => false, host = () => false, onCaption = () => {}, media = () => new Audio(), random = Math.random,
  subtle = globalThis.crypto?.subtle, location = null, audioBase,
  // T-4037: the walls between the listener and the speaker (sound-walls.js), a getter; null: none.
  walls = null,
  // T-4301: the timed sounds of a person's own recordings (human-lip-timings.js); null: loudness.
  lips = null } = {}) {
  const lipDriver = createLipDriver({ track: (clip) => lips?.track?.(clip)
    ?? (lips?.mode !== 'loudness' && (clip.source === 'pack' || clip.source === 'synthesis') ? clip.track : null) });
  let doc = null, roster = null, index = null, indexUrl = null, loading = null, failed = false;
  const shas = new Map();         // line id → its words' key (a clip is that and the voice that says it)
  const byId = new Map();         // line id → line
  const heard = new Set();        // greeting line ids heard this visit (they repeat once all are heard)
  const talked = new Set();       // conversation ids heard this visit
  const chatsDone = new Map();    // chat or pair id → clock when voiced (a day's chat once; a pair again after again_s)
  let clock = 0, next = 0, el = null, routed = null, speaking = null, said = 0, last = null, talk = null;
  let telling = null;             // a story or an answer being told to the visitor: { c, clips, texts, i, wait }
  let hushed = 0;                 // counts stop()s, so a telling still loading when its card closed is not begun
  let request = null, packLoad = null, primed = null, priming = null, stream = null;
  const readers = new WeakMap(); // an installed voice already heard from a particular actor

  // Keep background speech quiet on failure. A later player request can
  // recover a missing index after the device comes back online.
  let retryAt = 0;
  function load(explicit = false) {
    if (explicit && !index && !loading && clock >= retryAt) { doc = null; failed = false; }
    if (!library) return Promise.resolve(null);
    if (doc || failed) return Promise.resolve(doc);
    loading ??= (async () => {
      try {
        const r = await fetcher(new URL(`${scene}.json`, base));
        if (!r.ok) throw Error(`HTTP ${r.status}`);
        const d = await r.json();
        // Keep the local casting available if its remote audio index stalls.
        roster = d;
        // A missing index silences ambient talk. Interactive replies may use local speech.
        try {
          indexUrl = await (location ?? indexLocation({ fetcher, ...(audioBase ? { base: audioBase } : {}) }));
          const ir = await fetcher(indexUrl, { cache: 'no-cache' });
          index = ir.ok ? await ir.json() : null;
        } catch { index = null; }
        for (const l of d.lines) { shas.set(l.id, await textKey(l.text, subtle)); byId.set(l.id, l); }
        d.conversations ??= [];
        doc = d;
      } catch { failed = true; }
      if (!index) retryAt = clock + 30;
      loading = null; return doc;
    })();
    return loading;
  }
  const clipAt = (key) => { const c = index?.clips?.[key]; return c && typeof c.file === 'string' ? c : null; };
  // A person's own variant of the voice (their accent) where it is recorded, else the kind's voice.
  const clipOf = (line, variant = null) => (variant && clipAt(streetKey(shas.get(line?.id), `${line.voice}@${variant}`)))
    || clipAt(streetKey(shas.get(line?.id), line?.voice));
  // Who says a line: their own voice's recording where they have one (ownGreeter), else the kind's.
  const clipFor = (line, who) => (who?.own ? clipAt(sayKey(shas.get(line?.id), who.own)) : clipOf(line, who?.variant));
  const voicedTalk = (c) => c.turns.every((t) => clipOf(byId.get(t.line)));

  function element() {
    if (el) return el;
    const a = el = media(); a.preload = 'auto'; a.crossOrigin = 'anonymous';
    // T-3922: an element left on an old context (`route`) says nothing more.
    a.addEventListener?.('ended', () => { if (a === el && a.ended !== false && !speaking?.utterance) finish(true); });
    a.addEventListener?.('error', () => { if (a === el && a.error !== null && !speaking?.utterance) audioError(speaking); });
    return a;
  }
  function route() {
    const out = speech(); if (!out?.ctx || !out.bus) return false;
    if (routed?.ctx !== out.ctx) {
      try { routed?.node.disconnect(); routed?.wall?.disconnect(); routed?.gain.disconnect(); routed?.pan?.disconnect(); routed?.ear?.disconnect?.(); } catch {}
      // T-3922: sound woke on a new context (an iPhone back from another app). A media element
      // feeds one context only, ever, so the line under way ends and the next takes a new element.
      if (routed && el) { if (speaking) stop(); const old = el; el = null; try { old.pause(); old.removeAttribute('src'); old.load?.(); } catch {} }
      const ctx = out.ctx, node = ctx.createMediaElementSource(element()), gain = ctx.createGain();
      // Placed in space as the street's other sounds are (transport-audio.js): the panner turns
      // the voice to where the speaker stands; its own rolloff is off, the gain does the distance.
      let pan = null;
      try { if (typeof ctx.createPanner === 'function') { pan = ctx.createPanner(); pan.panningModel = 'HRTF'; pan.rolloffFactor = 0; } } catch { pan = null; }
      let wall = null;
      try { if (walls && typeof ctx.createBiquadFilter === 'function') { wall = ctx.createBiquadFilter(); wall.type = 'lowpass'; wall.Q.value = Math.SQRT1_2; wall.frequency.value = 20000; } } catch { wall = null; }
      if (wall) { node.connect(wall); wall.connect(gain); } else node.connect(gain);
      if (pan) { gain.connect(pan); pan.connect(out.bus); } else gain.connect(out.bus);
      let probe = null;
      try { if (typeof ctx.createAnalyser === 'function') { probe = ctx.createAnalyser(); probe.fftSize = VOICE.window; node.connect(probe); } } catch { probe = null; }
      routed = { ctx, node, gain, pan, wall, ear: probe, samples: probe ? new Uint8Array(VOICE.window) : null };
    }
    return true;
  }
  // WebKit may otherwise block a reply that arrives after the initiating tap.
  function prime() {
    if (!interactive || !globalThis.navigator?.userActivation?.isActive || speaking) return;
    let url;
    try {
      if (!route() || primed === el || priming === el) return;
      const a = el;
      a.src = url = URL.createObjectURL(new Blob([silentWav()], { type: 'audio/wav' }));
      const started = a.play();
      priming = a;
      Promise.resolve(started).then(() => {
        if (el === a) primed = a;
        if (a.src === url) a.pause();
      }, () => {}).finally(() => {
        if (priming === a) priming = null;
        URL.revokeObjectURL(url);
      });
    } catch { if (url) URL.revokeObjectURL(url); }
  }
  // Where a voice comes from: the speaker's head in the scene (three's world: x east, y up, z south).
  function headOf(actor) {
    const m = actor?.root?.matrixWorld?.elements ?? actor?.box?.matrixWorld?.elements;
    if (m && [m[12], m[13], m[14]].every(Number.isFinite) && (m[12] || m[13] || m[14])) return { x: m[12], y: m[13] + (actor.seated ? 0.75 : STREET.head_m), z: m[14] };
    return Number.isFinite(actor?.e) ? { x: actor.e, y: STREET.head_m, z: -actor.n } : null;
  }
  // How far the listener is: the eye where there is one (as the street's other sounds), else feet.
  function distanceTo(actor) {
    const e = ear(), h = headOf(actor);
    if (e && h && [e.x, e.y, e.z].every(Number.isFinite)) return Math.hypot(h.x - e.x, h.y - e.y, h.z - e.z);
    const v = visitor();
    return v ? Math.hypot(actor.e - v.e, actor.n - v.n) : Infinity;
  }
  function spokenGain(d, level, through) {
    // Keep a direct answer intelligible at the edge of the interaction radius.
    // Ambient talk falls away fully.
    const floor = interactive && (request?.kind === 'tell' || stream) ? .42 * level : 0;
    return Math.max(gainAt(d, level), floor) * (through?.gain ?? 1);
  }
  function place(actor, level, onset = false) {
    if (!routed) return 0;
    const d = distanceTo(actor), t = routed.ctx.currentTime ?? 0;
    const through = routed.wall ? wallsHeard(walls, headOf(actor)) : null;
    const g = spokenGain(d, level, through);
    if (through) routed.wall.frequency.setTargetAtTime(through.hz, t, 0.1);
    // A whisper can start within 30 ms. Set its level before playback so it
    // never begins at the last shout's gain. Smooth any movement afterwards.
    const volume = routed.gain.gain;
    if (onset && volume.setValueAtTime) volume.setValueAtTime(g, t);
    else if (volume.setTargetAtTime) volume.setTargetAtTime(g, t, 0.08);
    else volume.value = g;
    const h = headOf(actor);
    if (routed.pan && h) for (const axis of ['x', 'y', 'z']) {
      const param = routed.pan[`position${axis.toUpperCase()}`];
      if (param?.setTargetAtTime) param.setTargetAtTime(h[axis], t, 0.1); else if (param) param.value = h[axis];
    }
    return d;
  }
  function hush(s = speaking) {
    const a = s?.actor; if (!a || a.disposed) return;
    a.actions?.setTalk?.(false);
    lipDriver.reset();
    const mouth = a.actions?.mouth; if (mouth?.hush) mouth.hush(); else mouth?.say?.(null);
  }
  // A turn (or a greeting) has ended. A conversation goes on to its next turn after a breath.
  function finish(ended) {
    if (!speaking) return;
    speaking.clip?.release?.();
    hush(); speaking = null;
    if (telling) {
      if (!ended || ++telling.i >= telling.texts.length) { telling = null; endRequest(ended ? 'ended' : 'error'); return; }
      // A device reader may send end without start. Do not strand its next line.
      void prepareLine(telling, telling.i);
      telling.wait = clock + (telling.paragraph[telling.i] === telling.paragraph[telling.i - 1] ? .08 : STREET.paragraph_gap_s);
      return;
    }
    if (talk) {
      if (!ended) { endTalk(); return; }
      talk.turn++;
      if (talk.turn >= talk.talk.turns.length) { endTalk(); return; }
      talk.wait = clock + STREET.turn_gap_s[0] + random() * (STREET.turn_gap_s[1] - STREET.turn_gap_s[0]);
    }
  }
  function endTalk() {
    if (!talk) return;
    if (!talk.pair) days?.voiceChat?.(talk.chat, null);
    talk = null;
  }
  function endRequest(reason) {
    const r = request;
    if (!r) return;
    request = null;
    globalThis.document?.removeEventListener('visibilitychange', hideReader);
    r.controller.abort();
    if (r.accepted) r.options.onEnd?.({ personId: r.personId, reason });
  }
  function stop(reason = 'stopped') {
    hushed++;
    stream?.cancel();
    telling = null;
    if (speaking?.utterance) {
      const synth = speaking.synth;
      finish(false);
      try { synth.cancel(); } catch { /* The device may already have dropped its reader. */ }
    } else if (speaking) { try { el.pause(); } catch {} hush(); speaking = null; }
    endTalk();
    endRequest(reason);
  }

  // Device speech bypasses Web Audio. Apply the two sound levels at each paragraph and
  // cancel on hide even when animation frames are suspended.
  function hideReader() { if (globalThis.document?.hidden) stop(); }
  function candidate(actor, { personId = null, greet = false } = {}) {
    const id = personId ?? actor?.personId ?? actor?.id;
    if (!actor || actor.disposed || actor.indoors || actor.jauntHost || host(id) || actor.root?.visible === false) return null;
    const who = personVoice(doc, id) ?? (greet ? ownGreeter(doc, id) : null); if (!who) return null;
    return { id, actor, who };
  }

  // Play one line from one person; `level` the loudness at their side.
  function play(c, line, kind, level) {
    return playClip(c, clipFor(line, c.who), line, kind, level);
  }
  function playClip(c, clip, line, kind, level) {
    const out = speech(); if (!out?.audible || !route()) return false;
    if (!clip || stream) return false;
    const a = element();
    if (speaking) { try { a.pause(); } catch {} hush(); speaking = null; }
    const synthetic = clip.source === 'pack' || clip.source === 'synthesis';
    a.src = synthetic ? clip.url : new URL(clip.file, new URL('../', indexUrl)).href;
    // A small stable pitch and tempo difference within each synthetic voice family.
    // Timings follow media time, so the jaw stays aligned even when the rate changes.
    a.preservesPitch = !synthetic;
    a.playbackRate = synthetic ? request.casting.timbre : 1;
    void lips?.prepare?.(clip);
    const d = place(c.actor, level, interactive && !!request);
    speaking = { ...c, line, level, kind, clip, queued: clock }; said++; last = { person: c.id, line: line.id, kind };
    c.actor.actions?.setTalk?.(true);
    // The caption shows what is heard, and only near enough to make out the words; a telling's
    // words are on its card already.
    const own = speaking, shown = () => {
      if (own.retrying) return;
      if (speaking === own && request) startLine(own, clip.source ?? 'recording', a.duration || clip.seconds);
      if (speaking === own && kind !== 'tell' && (kind === 'greet' || d <= STREET.caption_m)) onCaption({ personId: c.id, actor: c.actor, text: line.text, kind });
    };
    try {
      const p = a.play();
      if (p?.then) p.then(shown, () => audioError(own)); else shown();
    } catch { audioError(own); }
    return true;
  }

  function say(c, kind) {
    const lines = linesFor(doc, c.who, kind, { hour: hour(), season: season(), heard }).filter((l) => clipFor(l, c.who));
    if (!lines.length) return false;
    const line = lines[Math.floor(random() * lines.length) % lines.length];
    heard.add(line.id); if (heard.size > doc.lines.length * 0.8) heard.clear();
    if (interactive) {
      if (!speech()?.audible) return false;
      void encounter(c.id, [line.text], { actor: c.actor, emotion: 'smile' }, kind);
      return true;
    }
    stop();
    return play(c, line, kind, STREET.greet_level);
  }

  // Explicit encounters share the same floor as stories, greetings and background talk.
  // Resolve at most one paragraph ahead. Closing a card owns both the current audio and
  // that pending paragraph, including any locally generated object URL.
  function available(r) {
    const actor = r.actor;
    return request === r && !!actor && !actor.disposed && !actor.indoors && !busy(r.kind)
      && !!speech()?.audible && !globalThis.document?.hidden && (!r.neural || r.voices.naturalVoiceEnabled());
  }
  function startLine(own, source, seconds) {
    if (!request || !telling || speaking !== own || own.started != null) return;
    own.started = clock;
    // A late lookup or a blocked autoplay is not a casting decision. Commit
    // only when this visitor actually hears the first line of an answer.
    const { visit } = request.options;
    if (request.direct && visit && !request.neural) {
      visit.source = source === 'recording' ? 'original' : 'pack';
      if (visit.source === 'original') visit.voiceId = own.clip.voice_id;
    }
    own.duration = Number.isFinite(seconds) && seconds > 0 ? seconds : Math.max(.5, own.line.text.length / 14);
    // The current line is actually playing. Until then its recording could fail,
    // requiring this same local renderer before any later line may use it.
    void prepareLine(telling, telling.i + 1);
    request.options.onStart?.({ personId: own.id, source, duration: own.duration,
      text: own.line.text, paragraph: telling.paragraph[telling.i] });
  }
  function progress(time, level, pose) {
    if (!request || speaking?.started == null) return;
    request.options.onProgress?.({ time, duration: speaking.duration, level, lips: pose });
  }
  async function audioError(own) {
    if (!own || speaking !== own || own.retrying) return;
    if (!interactive || !request || !telling || own.started != null) { finish(false); return; }
    // A hosted entry can still be missing offline. Do not restart a line that was heard.
    own.retrying = true;
    // A stalled request can resume while its replacement is being prepared.
    try { el.pause(); } catch {}
    const r = request;
    const { source } = own.clip;
    const i = telling.i;
    // A failed natural voice ends this reading. Never change the speaker.
    if (source === 'synthesis') { finish(false); return; }
    if (r.direct && source !== 'pack') {
      // Before any original audio has played a failed media request can
      // still use the complete offline answer. Never splice a partial one.
      if (i || !r.offlineWords) { finish(false); return; }
      const words = r.offlineWords;
      const fallback = await staticReply(r, words, []).catch(() => null);
      if (request !== r || speaking !== own) return;
      if (!fallback?.length || !fallback.every(Boolean)) { finish(false); return; }
      if (r.options.visit?.source) {
        r.options.onAlternative?.('pack');
        finish(false);
        return;
      }
      telling.texts = words;
      telling.clips = fallback;
      hush(); speaking = null;
      return;
    }
    if (source === 'pack') {
      // A failed pack download can still use an opted-in renderer.
      const replacement = await r.voices.fillVoice({ casting: r.casting, text: telling.texts[i],
        synthesize, signal: r.controller.signal });
      if (request !== r || speaking !== own) return;
      if (!replacement) { finish(false); return; }
      own.clip.release?.();
      telling.clips[i] = replacement;
    } else if (!synthesize && i === 0 && telling.texts.length > 1) {
      // The recording host failed before the first word. Recast the whole
      // reply once, excluding the failed file from the last-resort clips.
      const fallback = telling.clips.slice();
      fallback[i] = null;
      const clips = await staticReply(r, telling.texts, fallback).catch(() => null);
      if (request !== r || speaking !== own) return;
      if (!clips?.[i]) { finish(false); return; }
      telling.clips = clips;
    } else {
      telling.clips[i] = undefined;
      void prepareLine(telling, i);
    }
    hush(); speaking = null;
  }
  function readDevice(t, line, reader) {
    // Only the legacy, noninteractive 1904 card reader can reach the OS.
    if (interactive) return false;
    const r = request, { casting, voices } = r, synth = globalThis.speechSynthesis;
    if (!synth || synth.speaking || synth.pending) return false;
    const mouth = voices.deviceMouth(line.text, casting.rate);
    const pieces = [line.text];
    const own = speaking = { ...t.c, line, kind: r.kind, mouth, synth, queued: clock };
    let offset = 0;
    function nextPiece() {
      if (speaking !== own) return;
      if (!available(r)) { stop(); return; }
      if (!pieces.length) { finish(true); return; }
      const text = pieces.shift();
      try {
        const u = own.utterance = new SpeechSynthesisUtterance(text);
        u.voice = reader; u.lang = reader.lang; u.pitch = casting.pitch; u.rate = casting.rate;
        // The legacy card reader bypasses the Web Audio bus.
        const level = STREET.greet_level * casting.gain;
        u.volume = Math.min(1, Math.max(0, (speech().volume ?? 1) * level));
        const current = () => speaking === own && own.utterance === u;
        u.onstart = () => {
          if (!current()) return;
          if (!offset) {
            readers.set(own.actor, { personId: r.personId, profile: casting.profile, reader });
            // If playback failed, don't switch back and forth as later
            // recordings become available in the middle of this answer.
            if (t.clips[t.i + 1]?.reader !== reader) t.clips.fill({ source: 'device', reader }, t.i + 1);
            own.actor.actions?.setTalk?.(true);
            startLine(own, 'device', mouth.duration);
            if (r.kind === 'greet') onCaption({ personId: own.id, actor: own.actor, text: line.text, kind: r.kind });
          }
          mouth.anchor(offset, clock - own.started);
        };
        u.onboundary = ev => {
          if (current() && own.started != null) mouth.anchor(offset + ev.charIndex, clock - own.started);
        };
        u.onend = () => { if (current()) { offset += text.length; nextPiece(); } };
        u.onerror = () => { if (current()) finish(false); };
        synth.speak(u);
      } catch { finish(false); }
    }
    nextPiece();
    if (speaking !== own) return false;
    said++; last = { person: own.id, line: line.id, kind: r.kind };
    return true;
  }
  // An unreachable recording host must not hold up local replies. A late index
  // remains useful for the next question, so leave the shared fetch alone.
  async function bounded(pending) {
    if (!interactive || !pending) return pending;
    let timer;
    try {
      return await Promise.race([pending, new Promise(resolve => { timer = setTimeout(resolve, 2400); })]);
    } finally { clearTimeout(timer); }
  }
  async function loadPack() {
    if (!voicePack) return null;
    packLoad ??= Promise.resolve().then(() => fetcher(voicePack))
      .then(resp => resp.ok ? resp.json() : null).catch(() => null);
    const attempt = packLoad, pack = await bounded(attempt);
    // Keep one in-flight download across turns. A failed download should
    // still let "Try voice again" make a fresh attempt.
    if (pack === null && packLoad === attempt) packLoad = null;
    return pack;
  }
  // In a static walk prefer a complete pack performance, then the available
  // recordings. A live renderer can extend its pack one paragraph ahead.
  async function staticReply(r, words, partial) {
    const pack = await loadPack();
    if (!available(r)) return null;
    const local = words.map(text => r.voices.packClip(pack, voicePack, text, r.casting));
    if (local.every(Boolean)) return local;
    return partial.map((clip, i) => clip ?? local[i]);
  }
  function prepareLine(t, i) {
    if (i >= t.texts.length || t.clips[i] !== undefined || t.pending.has(i)) return;
    t.pending.add(i);
    const r = request;
    const ready = async () => {
      const pack = r.neural ? null : await loadPack();
      if (request !== r) return null;
      // Check the full performance before cutting a long answer to fit the
      // optional reader. Keep the card's paragraph numbers after splitting.
      const recorded = r.voices.packClip(pack, voicePack, t.texts[i], r.casting);
      if (recorded) return recorded;
      const pieces = (synthesize || r.neural) && r.voices.speechPieces(t.texts[i], r.neural);
      if (pieces?.length > 1) {
        t.texts.splice(i, 1, ...pieces);
        t.clips.splice(i, 1, ...pieces.map(() => undefined));
        t.paragraph.splice(i, 1, ...pieces.map(() => t.paragraph[i]));
      }
      if (r.neural) return r.voices.naturalClip(r.casting, t.texts[i], r.controller.signal);
      return r.voices.fillVoice({ casting: r.casting, text: t.texts[i], pack: pieces?.length > 1 ? pack : null,
        packUrl: voicePack, synthesize, signal: r.controller.signal });
    };
    return ready().catch(() => null).then(clip => {
      t.pending.delete(i);
      if (request === r) t.clips[i] = clip ?? false;
    });
  }
  function encounter(personId, texts, options, kind = 'tell') {
    stop();
    const actor = options.actor ?? humans?.get?.(personId);
    const words = (texts ?? []).map(t => String(t ?? '').trim()).filter(Boolean);
    if (!words.length || !actor || actor.disposed || actor.indoors || busy(kind) || !speech()?.audible) return Promise.resolve(false);
    prime();
    const r = request = { personId, actor, kind, options, controller: new AbortController() };
    // Even if a browser fetch or external callback never settles, a closed card's
    // promise resolves immediately. Late completions can only touch their own request.
    const cancelled = new Promise(resolve => r.controller.signal.addEventListener('abort', () => resolve(false), { once: true }));
    return Promise.race([queue(r, words), cancelled]);
  }
  // Use only this person's primary performer, never a different accent or
  // a recording with the same words made for another character. The media
  // index can contain superseded takes as well as the current cast.
  async function original(r, words, keys, who) {
    const speaker = speakersOf(roster, r.personId)[0];
    if (!speaker || !index) return null;
    let voice = r.options.visit?.voiceId;
    function take(key) {
      const clip = key && clipAt(sayKey(key, speaker));
      if (!clip || clip.speaker !== speaker || clip.text_sha256 !== key || !clip.voice_id
        || (voice && clip.voice_id !== voice) || !['street', 'tale'].includes(clip.part)) return null;
      voice = clip.voice_id;
      return clip;
    }
    const exact = keys.map(take);
    if (exact.length && exact.every(Boolean)) return { clips: exact, words };
    // Only a generic hello may be replaced by a greeting from the
    // actor's script. Its caption changes with playback. Never rewrite a
    // quest cue or a historical answer. The header still identifies the speaker.
    if (r.options.opening && words.length === 1 && who) {
      for (const line of linesFor(roster, who, 'greet', { hour: hour(), season: season() })) {
        const clip = take(shas.get(line.id));
        if (clip) return { clips: [clip], words: [line.text] };
      }
      // Some shared roles have no scheduled street lines in this scene.
      // Look only for neutral salutations from this exact performer.
      const period = timeOf(hour());
      const greetings = period ? ['Good ' + period + '.', 'Good ' + period + '!', 'Good ' + period + ' to you.'] : [];
      greetings.push('How do you do?');
      if (period === 'evening') greetings.push('Good evening, dear.');
      for (const hello of greetings) {
        const clip = take(await textKey(hello, subtle));
        if (clip) return { clips: [clip], words: [hello] };
      }
    }
    return null;
  }
  async function queue(r, words) {
    const { personId, actor, options } = r;
    const decline = () => { if (request === r) endRequest('unavailable'); return false; };
    globalThis.document?.addEventListener('visibilitychange', hideReader);
    try {
      // A runtime-only import keeps the offline narration builder independent of devices.
      const voices = await import('./encounter-voices.js');
      r.voices = voices;
      const direct = interactive && r.kind === 'tell' && options.conversation === true;
      // Select the renderer before playing anything. Once the visitor chooses
      // browser voices, use the same profile even on longer biography cards.
      const card = !direct && interactive && r.kind === 'tell' && (options.readFull || options.questionCard);
      r.direct = direct;
      r.neural = (direct || card || options.localGreeting) && voices.naturalVoiceEnabled();
      if (options.localGreeting && !r.neural) return decline();
      if (!r.neural) await bounded(load(true));
      if (!available(r)) return decline();
      const who = r.neural ? null : personVoice(roster, personId) ?? ownGreeter(roster, personId);
      r.casting = voices.encounterVoice(personId, { ...options, actor,
        voice: direct || options.biography ? undefined : who?.voice });
      const previous = readers.get(actor);
      if (previous?.personId === personId && previous?.profile === r.casting.profile) r.casting.reader = previous.reader;
      // Tiny, age-specific utterances belong to the encounter writer. Never put
      // an adult greeting, answer or tale in a toddler's mouth.
      if (r.casting.toddler && !(card && options.biography && r.neural) && !(interactive && options.child && words.every(w => w.length <= 48))) return decline();
      const echo = String(options.lead ?? '').trim();
      const keys = r.neural || !index ? [] : await Promise.all(words.map(w => textKey(w, subtle)));
      if (!available(r)) return decline();
      const speakers = r.neural || direct || !index ? [] : speakersOf(doc, personId);
      // Some 1835 boys have a townsman's questions but no street voice.
      // Only borrow the shared boy's exact answer or its follow-up, never
      // a greeting, another resident's personal recording or an adult take.
      if (!direct && interactive && r.kind === 'tell' && String(scene) === '1835' && !who && !speakers.length
        && options.child && options.age >= 5 && options.age < 16 && !options.toddler
        && r.casting.profile === 'c2' && r.casting.delivery === 'talk' && r.casting.emotion === 'concentration'
        && words.length === 1 && !echo) {
        const boy = STREET_SPEAKER('boy');
        const clip = clipAt(sayKey(keys[0], boy));
        if (clip?.scene === '1835' && clip.part === 'tale' && clip.speaker === boy && clip.text_sha256 === keys[0]
          && /^a35-tm-(auction|surveyor|fur)(\.more0)?:0@street:boy$/.test(clip.part_id)) speakers.push(boy);
      }
      // Keep the whole answer in one voice where possible. A variant with only the
      // first sentence loses to the kind's complete recording, as before.
      const takes = speakers.map(s => keys.map(key => clipAt(sayKey(key, s))));
      const whole = takes.findIndex(row => row.every(Boolean));
      let clips;
      if (r.neural) {
        clips = words.map(() => undefined);
      } else if (direct) {
        const choice = options.visit?.source;
        const recorded = await original(r, words, keys, who);
        if (!available(r)) return decline();
        if (recorded && choice !== 'pack') {
          r.offlineWords = words;
          ({ words, clips } = recorded);
        } else {
          const local = await staticReply(r, words, []);
          if (!available(r)) return decline();
          if (choice === 'original') {
            if (local.length) options.onAlternative?.('pack');
            return decline();
          }
          if (recorded) options.onAlternative?.('original');
          if (!local.length && !synthesize) return decline();
          clips = local.length ? local : words.map(() => undefined);
        }
      } else if (whole >= 0) {
        clips = takes[whole];
        const lead = echo && clipAt(sayKey(await textKey(echo, subtle), speakers[whole]));
        if (lead) { clips.unshift(lead); words.unshift(echo); }
      } else if (interactive) {
        clips = words.map((_, i) => takes.map(row => row[i]).find(Boolean));
        if (card && !synthesize) {
          clips = await staticReply(r, words, []);
          if (!clips.length) return decline();
        } else if (words.length > 1 && !synthesize) clips = await staticReply(r, words, clips);
      } else {
        // Callers outside interactive scenes still opt in to a complete 1904 reading.
        if (!options.readFull || String(scene) !== '1904') return decline();
        const reader = await voices.deviceReader(r.casting, r.controller.signal);
        if (!reader) return decline();
        clips = words.map(() => ({ source: 'device', reader }));
      }
      if (!clips || !available(r)) return decline();
      const t = { c: { id: personId, actor, who }, clips, texts: words, paragraph: words.map((_, i) => i),
        i: 0, wait: clock, pending: new Set() };
      await prepareLine(t, 0);
      if (!available(r) || !t.clips[0]) return decline();
      r.accepted = true;
      telling = t;
      return true;
    } catch { return decline(); }
  }

  const standing = (a) => !a.path || !!a.path.arrived;
  const walking = (a) => !!a && !standing(a);
  /** Who is talking together: the day's two-person chats (human-days.js `chats`), and any two
   *  voiced people standing out of doors within STREET.pair_m of each other (a household out at
   *  its door together, as the crowd hands them over), each pair once. */
  function chatsNow() {
    const out = [...(days?.chats?.() ?? [])], taken = new Set(out.flatMap((c) => c.members));
    const near = (humans?.actors ?? []).filter((a) => !taken.has(a) && candidate(a) && standing(a) && distanceTo(a) < STREET.hear_m);
    for (let i = 0; i < near.length; i++) for (let j = i + 1; j < near.length; j++) {
      const a = near[i], b = near[j];
      if (taken.has(a) || taken.has(b) || Math.hypot(a.e - b.e, a.n - b.n) > STREET.pair_m) continue;
      const ids = [a.chatId ?? a.personId ?? a.id, b.chatId ?? b.personId ?? b.id].map(String).sort();
      out.push({ id: `pair:${ids.join('|')}`, members: [a, b], pair: true });
      taken.add(a); taken.add(b);
    }
    return out;
  }
  const doneWith = (chat) => {
    const at = chatsDone.get(chat.id);
    return at != null && (!chat.pair || clock - at < STREET.again_s);
  };
  // Two people talking together, near enough to hear and both voiced: one of them begins.
  function overhear() {
    if (busy() || !speech()?.audible) return;
    let best = null;
    for (const chat of chatsNow()) {
      if (doneWith(chat)) continue;
      const pair = chat.members.map(candidate);
      if (pair.some((x) => !x)) continue;
      const d = Math.min(...pair.map((x) => distanceTo(x.actor)));
      if (!(d < STREET.hear_m) || (best && best.d <= d)) continue;
      const fits = talksFor(doc, pair, { hour: hour(), season: season(), heard: talked }).filter((x) => voicedTalk(x.talk));
      if (fits.length) best = { chat, pair, d, pick: fits[Math.floor(random() * fits.length) % fits.length] };
    }
    if (!best) return;
    let { chat } = best;
    const { pair, pick } = best;
    chatsDone.set(chat.id, clock);
    const hold = 12 * pick.talk.turns.length + 20;   // long enough for every turn and its breath
    // Two met at rest are stood still to talk it through, turned to each other, their day
    // waiting (human-days.js pairUp): nobody talks a conversation walking off about the yard.
    if (chat.pair && days?.pairUp) {
      const id = days.pairUp(pair[0].actor, pair[1].actor, hold);
      if (id == null) return;
      chatsDone.set(id, clock);
      chat = { id, members: chat.members, pair: false, held: true };
    }
    talked.add(pick.talk.id);
    if (talked.size >= doc.conversations.length * 0.8) talked.clear();
    // The day lets them part when it is done.
    if (!chat.pair && !chat.held) days?.voiceChat?.(chat.id, hold);
    talk = { chat: chat.id, pair: !!chat.pair, talk: pick.talk, speakers: pick.a ? [pair[1], pair[0]] : pair, turn: 0, wait: clock };
  }

  return {
    load,
    // Run within the tap, before an asynchronous model or cache lookup.
    primeReply() { if (!stream && !request && !speaking && !busy('tell') && speech()?.audible) prime(); },
    // Lend Free chat the element unlocked by the original tap, with the same
    // position, wall filtering and narration bus as a written answer. A new
    // request reclaims it synchronously, before assigning another source.
    replyOutput(actor, cancel) {
      if (!interactive || stream || speaking || request || busy('tell') || !speech()?.audible || !route()) return null;
      const output = stream = {
        media: el,
        cancel,
        place(gain, onset = false) {
          if (stream !== output || busy('tell') || routed?.ctx !== speech()?.ctx || !speech()?.audible) return false;
          place(actor, STREET.greet_level * gain, onset);
          return true;
        },
        release() { if (stream === output) stream = null; },
      };
      return output;
    },
    get state() {
      return { loaded: !!doc, failed, speaking: speaking ? { person: speaking.id, line: speaking.line.id } : null, said, last,
        talk: talk ? { chat: talk.chat, id: talk.talk.id, turn: talk.turn, of: talk.talk.turns.length } : null,
        telling: telling ? { person: telling.c.id, paragraph: telling.paragraph[telling.i], of: telling.paragraph.at(-1) + 1 } : null };
    },
    /** Someone the visitor greeted answers. Loads the lines the first time (a tap). `actor`: the
     *  figure greeted, where the caller has it (a coachman drawn by his team is not the actor his
     *  day registered); else theirs by id. A greeting is answered with a card open (Kevin
     *  2026-12-07: Greet pressed beside the question card said nothing): busy('greet'). */
    greet(personId, actor = null, cast = null) {
      const asked = hushed;
      const go = () => {
        if (asked !== hushed) return false;
        const fig = actor && !actor.disposed && actor.root?.visible !== false ? actor : humans?.get?.(personId);
        const c = candidate(fig, { personId, greet: true });
        if (busy('greet')) return false;
        if (c && say(c, 'greet')) return true;
        if (!interactive || !fig || fig.disposed || fig.indoors || fig.jauntHost || host(personId)
          || fig.root?.visible === false || !speech()?.audible) return false;
        void encounter(personId, ['Good day to you.'], { actor: fig, emotion: 'smile' }, 'greet');
        return true;
      };
      const recorded = () => {
        if (doc || !library) return go();
        void bounded(load()).then(go);
        return false;
      };
      if (!interactive || !cast) return recorded();
      void import('./encounter-reader.js').then(async reader => {
        if (asked !== hushed) return;
        if (!reader.naturalVoiceEnabled()) return recorded();
        const fig = actor ?? humans?.get?.(personId);
        if (!fig || fig.jauntHost || host(personId) || !speech()?.audible) return;
        const profile = await cast();
        if (asked !== hushed || !reader.naturalVoiceEnabled() || fig.root?.visible === false) return;
        const greeting = profile.toddler || profile.age != null && profile.age < 5 ? 'Hi!' : 'Good day to you.';
        return encounter(personId, [greeting], { ...profile, actor: fig, emotion: 'smile', localGreeting: true }, 'greet');
      }).catch(() => {});

      return false;
    },
    update(dt = 0) {
      clock += dt;
      if (stream) return;
      if (request) {
        if (!available(request)) { stop(); return; }
        if (!telling) return;
      }
      if (speaking) {
        const a = speaking.actor;
        if (!request && (!a || a.disposed || a.indoors || busy(speaking.kind === 'greet' ? 'greet' : undefined)
          || speech()?.audible === false)) { stop(); return; }
        if (talk && talk.speakers.some((p) => walking(p.actor))) { stop(); return; }   // one has set off: the talk is over
        if (request && clock - speaking.queued > (speaking.duration ?? 0) * 2 + 12) {
          if (interactive && speaking.clip && speaking.started == null) void audioError(speaking);
          else stop('timeout');
          return;
        }
        if (speaking.utterance) {
          if (speaking.started != null) {
            const time = clock - speaking.started;
            const { level, lips } = speaking.mouth.drive(a.actions?.mouth, time);
            progress(time, level, lips);
          }
          return;
        }
        place(a, speaking.level);
        let level = null;
        if (routed?.ear && el && !el.paused) { routed.ear.getByteTimeDomainData(routed.samples); level = voiceLevel(routed.samples); }
        // T-4301: a line with timed sounds shapes the lips sound by sound; any other, by its loudness.
        const ctx = routed?.ctx, latency = (Number(ctx?.outputLatency) || 0) + (Number(ctx?.baseLatency) || 0);
        lipDriver.drive(a.actions?.mouth, { voice: { level }, now: clock,
          cue: el && !el.paused ? { clip: speaking.clip, t: el.currentTime, latency } : null });
        progress(Math.max(0, (el?.currentTime ?? 0) - latency), level, lipDriver.mode === 'timed' ? lipDriver.pose : null);
        return;
      }
      if (telling) {
        if (clock < telling.wait) return;
        const t = telling, i = t.i, clip = t.clips[i];
        if (clip === undefined) return;   // next paragraph is still being rendered
        if (!clip) { stop('unavailable'); return; }
        const line = { id: `tell:${i}`, text: t.texts[i] };
        // Acted whispers already have a quieter performance. Applying
        // synthetic whisper gain again buried the clue in the street mix.
        const whispered = interactive && request.kind === 'tell' && clip.source === 'pack'
          && request.casting.delivery === 'whisper';
        const started = clip.reader ? readDevice(t, line, clip.reader)
          : playClip(t.c, clip, line, request.kind, STREET.greet_level * (whispered ? 1 : request.casting.gain));
        if (!started) stop('error');
        return;
      }
      if (talk) {
        if (busy() || speech()?.audible === false) { stop(); return; }
        if (clock < talk.wait) return;
        const t = talk.talk.turns[talk.turn], who = talk.speakers[t.who === 'a' ? 0 : 1];
        if (!who?.actor || who.actor.disposed || who.actor.indoors) { endTalk(); return; }
        const [x, y] = talk.speakers.map((p) => p.actor);
        if (Math.hypot(x.e - y.e, x.n - y.n) > STREET.apart_m || walking(x) || walking(y)) { endTalk(); return; }   // they have parted
        if (!(distanceTo(who.actor) < STREET.hear_m)) { endTalk(); return; }   // walked out of earshot: they talk on unheard
        if (!play(who, byId.get(t.line), 'talk', STREET.level)) endTalk();
        return;
      }
      if (!library || clock < next) return;
      next = clock + STREET.look_s;
      if (!doc) { void load(); return; }
      overhear();
    },
    /** Queue paragraphs, preferring exact recordings. A false result leaves captions.
     *  onStart({text, paragraph, source, duration}) starts each actual audio paragraph,
     *  onProgress({time, duration, level, lips}) follows in seconds, onEnd({reason}) ends
     *  the whole accepted telling once. The lip pose is a live view for this frame. */
    speak(personId, texts, options = {}) { return encounter(personId, texts, options); },
    stop,
    dispose() { stop(); try { routed?.node.disconnect(); routed?.wall?.disconnect(); routed?.gain.disconnect(); routed?.pan?.disconnect(); } catch {} routed = null; },
  };
}
