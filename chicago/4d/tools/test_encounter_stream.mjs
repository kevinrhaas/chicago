#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// Generated replies must never use the narration catalogue, web voices or a server.
import assert from 'node:assert/strict';
import { createReplyVoice } from '../renderers/web/js/encounter-stream.js';
import { beginPerformance } from '../renderers/web/js/human-performance.js';

const offline = { name: 'Daniel', lang: 'en-GB', localService: true };
const online = { name: 'Alex', lang: 'en-US', localService: false };
const settle = () => new Promise(resolve => setTimeout(resolve, 0));
const frames = new Set(), requests = [];
let time = 0;
globalThis.document = new EventTarget();
globalThis.fetch = url => { requests.push(url); throw Error('unexpected fetch'); };
globalThis.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
globalThis.setInterval = fn => { frames.add(fn); return fn; };
globalThis.clearInterval = fn => frames.delete(fn);
Object.defineProperty(globalThis.performance, 'now', { value: () => time });
function frame(ms = 32) { time += ms; for (const fn of [...frames]) fn(); }

function engine() {
  const synth = Object.assign(new EventTarget(), {
    voices: [online, offline], sent: [], cancelled: 0,
    getVoices() { return this.voices; },
    speak(u) { this.sent.push(u); this.speaking = true; u.onstart(); },
    end() { this.sent.at(-1).onend(); this.speaking = false; },
    cancel() { this.cancelled++; this.speaking = false; this.sent.at(-1)?.onerror(); },
  });
  globalThis.speechSynthesis = synth;
  return synth;
}
function speaker() {
  const poses = [], levels = [], states = [];
  const actor = { personId: 'test', actions: { setTalk(v) { actor.talking = v; },
    mouth: { articulate(pose) { poses.push([...pose]); }, say() {}, hush() { actor.hushed = true; } } } };
  const options = { who: { personId: actor.personId, age: 32, sex: 'm' }, actor, volume: () => .65,
    soundOn: () => !actor.muted, onState: s => states.push(s), onLevel: v => levels.push(v) };
  return { actor, poses, levels, states, options };
}

// First sentence starts before generation ends. Keep the speaker even if
// a preferred local voice appears later. The card owns its performance.
{
  const synth = engine(), s = speaker(), performance = beginPerformance(s.actor);
  const reply = createReplyVoice(s.options);
  reply.push('An apple for the road.', { delivery: 'whisper', emotion: 'smile' });
  await settle();
  assert.deepEqual(s.states, ['speaking']);
  const first = synth.sent[0];
  assert.equal(first.voice, offline);
  first.onboundary({ charIndex: 0 });
  for (let i = 0; i < 10; i++) frame();
  assert.ok(s.poses.some(p => p[0] > 0) && s.levels.some(v => v > 0));
  synth.voices.unshift({ ...online, localService: true });
  reply.push('Over here!', 'shout');
  reply.finish();
  reply.push('Too late.');
  assert.equal(synth.sent.length, 1);
  synth.end(); await settle();
  const second = synth.sent[1];
  assert.equal(second.text, 'Over here!');
  assert.equal(second.voice, offline);
  assert.ok(second.volume > first.volume && second.rate > first.rate && second.pitch > first.pitch);
  first.onend(); first.onerror(); // late events cannot end a new sentence
  assert.ok(s.actor.talking);
  synth.end(); await settle();
  assert.deepEqual(s.states, ['speaking', 'done']);
  assert.equal(synth.sent.length, 2);
  assert.ok(s.actor.hushed && !s.actor.talking && !s.levels.at(-1));
  assert.ok(performance.active && s.actor.conversation === performance);
  performance.end();
  reply.stop(); assert.equal(synth.cancelled, 0);
}

// Speech can catch up with the writer, then wait for another sentence.
{
  const synth = engine(), s = speaker(), reply = createReplyVoice(s.options);
  reply.push('Here we are.');
  await settle(); synth.end(); await settle();
  assert.deepEqual(s.states, ['speaking']);
  const long = 'We could walk beside the river and meet them at the landing. '.repeat(7).trim();
  reply.push(long, 'sad'); reply.finish();
  for (let i = 1; i < 10 && s.states.at(-1) !== 'done'; i++) {
    await settle();
    assert.ok(synth.sent[i].text.length <= 180);
    synth.end(); await settle();
  }
  assert.equal(synth.sent.slice(1).map(u => u.text).join(''), long);
  assert.equal(s.states.at(-1), 'done');
  assert.equal(s.actor.conversation.active, false);
}

// A reader already in use belongs to someone else, even if speech is pending.
for (const flag of ['speaking', 'pending', 'paused']) {
  const synth = engine(), s = speaker(), reply = createReplyVoice(s.options);
  synth[flag] = true;
  reply.push('May I ask you?'); reply.finish(); await settle(); reply.stop();
  assert.deepEqual(s.states, ['caption']);
  assert.equal(synth.sent.length + synth.cancelled, 0);
}
{
  const s = speaker(), reply = createReplyVoice(s.options);
  globalThis.speechSynthesis = { getVoices: () => [online, { ...offline, localService: undefined }] };
  reply.push('This should stay on screen.'); reply.finish(); await settle();
  assert.deepEqual(s.states, ['caption']);
}
{
  const synth = engine(), s = speaker(), reply = createReplyVoice(s.options);
  synth.voices = [online];
  reply.push('A late reply.'); reply.stop();
  synth.voices.push(offline); synth.dispatchEvent(new Event('voiceschanged')); await settle();
  assert.equal(synth.sent.length + synth.cancelled, 0);
  assert.deepEqual(s.states, []);
}
for (const replaced of [false, true]) {
  const synth = engine(), s = speaker(), first = beginPerformance(s.actor);
  const reply = createReplyVoice(s.options);
  synth.voices = [online];
  reply.push('A voice at last.'); reply.finish();
  const card = replaced ? beginPerformance(s.actor) : first;
  synth.voices.push(offline); synth.dispatchEvent(new Event('voiceschanged')); await settle();
  if (!replaced) { assert.equal(synth.sent[0].voice, offline); synth.end(); await settle(); }
  assert.deepEqual(s.states, replaced ? ['caption'] : ['speaking', 'done']);
  assert.equal(synth.sent.length, replaced ? 0 : 1);
  assert.ok(card.active);
  card.end();
}
{
  const synth = engine(), s = speaker(), reply = createReplyVoice(s.options);
  reply.push('<speak><voice name="Other">Unexpected.</voice></speak>'); reply.finish(); await settle();
  assert.deepEqual(s.states, ['caption']);
  assert.equal(synth.sent.length, 0);
}
{
  // A blocked main thread can delay our watchdog past the start callback.
  const synth = engine(), s = speaker(), reply = createReplyVoice(s.options);
  synth.speak = u => synth.sent.push(u);
  reply.push('Late to the street.'); reply.finish(); await settle();
  time += 6001;
  synth.sent[0].onstart();
  assert.deepEqual(s.states, ['caption']);
  assert.equal(synth.cancelled, 1);
}

// Cancel pending and playing speech on interruption, mute, a hidden tab,
// disposal or a reader failing to report a start or end. No queued tail.
for (const reason of ['stop', 'replace', 'mute', 'hidden', 'dispose', 'timeout', 'no-start', 'error', 'throw']) {
  const synth = engine(), s = speaker(), reply = createReplyVoice(s.options);
  if (reason === 'no-start') synth.speak = u => synth.sent.push(u);
  if (reason === 'throw') synth.speak = () => { throw Error('not allowed'); };
  reply.push('The first line.'); reply.push('Do not read this.'); reply.finish(); await settle();
  const first = synth.sent[0];
  if (reason === 'stop') reply.stop();
  if (reason === 'replace') {
    const next = createReplyVoice(speaker().options);
    next.push('A different reply.'); await settle();
    first.onend(); first.onstart(); reply.stop();
    assert.equal(synth.sent.at(-1).text, 'A different reply.');
    assert.ok(synth.speaking);
    synth.end(); next.finish();
  }
  if (reason === 'mute') s.actor.muted = true;
  if (reason === 'dispose') s.actor.disposed = true;
  if (reason === 'hidden') {
    document.hidden = true;
    document.dispatchEvent(new Event('visibilitychange'));
    document.hidden = false;
  }
  if (reason === 'error') first.onerror();
  frame(60000);
  first?.onstart(); first?.onend(); first?.onerror(); reply.stop(); await settle();
  assert.equal(synth.cancelled, ['error', 'throw'].includes(reason) ? 0 : 1, reason);
  assert.ok(!synth.sent.some(u => u.text === 'Do not read this.'), reason);
  if (!['stop', 'replace'].includes(reason)) assert.equal(s.states.at(-1), 'caption', reason);
  assert.equal(frames.size, 0);
}
assert.deepEqual(requests, []);
console.log('PASS streaming reply voice, local readers only, ordering, motion, interruption, mute and timeouts');
