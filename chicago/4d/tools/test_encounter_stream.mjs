#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// Offline gate. Keep the actual voice selection and queue. Simulate only the
// neural engine and media element, with an installed OS voice as a trap.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { createReplyVoice } from '../renderers/web/js/encounter-stream.js';
import { useNaturalVoice } from '../renderers/web/js/encounter-reader.js';
import { beginPerformance } from '../renderers/web/js/human-performance.js';

const hooks = registerHooks({ resolve(spec, parent, next) {
  if (spec === './encounter-neural.js') return { shortCircuit: true,
    url: 'data:text/javascript,export const renderNeural = x => globalThis.testRender(x)' };
  return next(spec, parent);
} });
const frames = new Set(), requests = [], calls = [], audio = [], urls = [];
const settle = () => new Promise(resolve => setTimeout(resolve, 0));
const readBlob = globalThis.fetch;
let time = 0, playback;
globalThis.document = new EventTarget();
globalThis.fetch = url => { requests.push(url); throw Error('unexpected fetch'); };
globalThis.speechSynthesis = {
  getVoices: () => [{ lang: 'en-US', name: 'Samantha', localService: true }],
  speak: () => requests.push('OS voice'), cancel: () => requests.push('OS cancel'),
};
globalThis.SpeechSynthesisUtterance = class {};
globalThis.Audio = class {
  constructor() { audio.push(this); }
  currentTime = 0;
  play() {
    if (playback === 'throw') throw Error('blocked');
    if (playback === 'reject') return Promise.reject(Error('blocked'));
    if (playback !== 'no-start') this.onplaying();
  }
  pause() { this.paused = true; }
  removeAttribute(name) { delete this[name]; }
};
globalThis.setInterval = fn => { frames.add(fn); return fn; };
globalThis.clearInterval = fn => frames.delete(fn);
Object.defineProperty(globalThis.performance, 'now', { value: () => time });
function frame(ms = 32) { time += ms; for (const fn of [...frames]) fn(); }
function render(options) {
  calls.push(options);
  const url = URL.createObjectURL(new Blob(['voice']));
  urls.push(url);
  return { url, seconds: 2 };
}
function speaker(age = 30, sex = 'f') {
  const poses = [], levels = [], states = [];
  const actor = { personId: 'pa1904_young_lawrence_a_c1900_katie_lyden',
    actions: { setTalk(v) { actor.talking = v; },
      mouth: { articulate(pose) { poses.push([...pose]); }, say() {}, hush() { actor.hushed = true; } } } };
  const speech = { replyOutput(fig, cancel) {
    assert.equal(fig, actor);
    const media = new Audio();
    actor.interrupt = cancel;
    return { media, release() { actor.interrupt = null; },
      place(gain) { media.gain = gain; return true; } };
  } };
  const options = { speech, who: { personId: actor.personId, age, sex, child: age < 16 }, actor, volume: () => .65,
    soundOn: () => !actor.muted, onState: s => states.push(s), onLevel: v => levels.push(v) };
  return { actor, poses, levels, states, options };
}

globalThis.testRender = render;
useNaturalVoice(false);
{
  const s = speaker(), reply = createReplyVoice(s.options);
  reply.push('Please tell me a little more.'); reply.finish(); await settle();
  assert.deepEqual(s.states, ['caption']);
  assert.equal(calls.length + audio.length, 0);
}
useNaturalVoice(true);
// The first sentence can play before the writer finishes. Render only the
// next sentence in advance. Keep the same voice through changes in tone.
{
  const s = speaker(), card = beginPerformance(s.actor);
  const reply = createReplyVoice(s.options);
  reply.push('An apple for the road.', { delivery: 'whisper', emotion: 'smile' });
  await settle();
  assert.deepEqual(s.states, ['speaking']);
  const first = audio[0], stale = first.onended;
  assert.equal(first.src, urls[0]);
  assert.equal(first.gain, .76);
  assert.equal(first.preservesPitch, false);
  for (let i = 0; i < 10; i++) { first.currentTime += .05; frame(); }
  assert.ok(s.poses.some(p => p[0] > 0) && s.levels.some(v => v > 0));
  reply.push('Over here!', 'shout'); reply.push('Mind the step.');
  reply.finish(); reply.push('Too late.');
  await settle();
  assert.equal(calls.length, 2);
  assert.equal(audio.length, 1);
  first.onended(); await settle();
  await assert.rejects(readBlob(urls[0]));
  const second = audio[1];
  assert.equal(second.playbackRate, first.playbackRate);
  assert.ok(second.gain > first.gain);
  stale(); assert.ok(s.actor.talking);
  second.onended(); await settle();
  assert.deepEqual(s.states, ['speaking']);
  audio[2].onended(); await settle();
  assert.deepEqual(calls.map(x => [x.profile, x.delivery, x.text]), [
    ['f1', 'whisper', 'An apple for the road.'], ['f1', 'shout', 'Over here!'], ['f1', 'talk', 'Mind the step.'],
  ]);
  assert.deepEqual(s.states, ['speaking', 'done']);
  assert.ok(s.actor.hushed && !s.actor.talking && !s.levels.at(-1));
  assert.ok(card.active && s.actor.conversation === card);
  card.end(); reply.stop();
}

// A reader may catch up with a writer. Retain each word, even at a split.
{
  const s = speaker(), reply = createReplyVoice(s.options);
  reply.push('Here we are.'); await settle();
  audio.at(-1).onended(); await settle();
  assert.deepEqual(s.states, ['speaking']);
  const start = calls.length;
  const long = 'We could walk beside the river and meet them at the landing. '.repeat(7).trim();
  reply.push(long, 'sad'); reply.finish();
  for (let i = 0; i < 10 && s.states.at(-1) !== 'done'; i++) {
    await settle();
    audio.at(-1).onended();
  }
  assert.ok(calls.slice(start).every(x => x.text.length <= 180));
  assert.equal(calls.slice(start).map(x => x.text).join(''), long);
  assert.equal(s.states.at(-1), 'done');
  assert.equal(s.actor.conversation.active, false);
}
for (const [age, sex, profile] of [[58,'f','f2'], [29,'m','m1'], [60,'m','m2'], [9,'f','c1'], [9,'m','c2']]) {
  const s = speaker(age, sex), reply = createReplyVoice(s.options);
  reply.push('Yes.'); reply.finish(); await settle();
  assert.equal(calls.at(-1).profile, profile);
  audio.at(-1).onended();
  assert.deepEqual(s.states, ['speaking', 'done']);
}

// Replacing the rig before a render completes cannot animate the new owner.
for (const replace of [false, true]) {
  const s = speaker(), first = beginPerformance(s.actor), reply = createReplyVoice(s.options);
  let resolve;
  globalThis.testRender = options => new Promise(done => { resolve = () => done(render(options)); });
  reply.push('A late answer.'); reply.finish(); await settle();
  if (!replace) reply.stop();
  const card = replace ? beginPerformance(s.actor) : first;
  resolve(); await settle();
  assert.deepEqual(s.states, replace ? ['caption'] : []);
  assert.ok(card.active && !s.actor.talking);
  await assert.rejects(readBlob(urls.at(-1)));
  card.end();
}
for (const fail of [() => null, () => { throw Error('no model'); },
  () => ({ url: 'https://example.org/no.wav', seconds: 2 }), () => ({ url: '/voice.wav', seconds: 2 })]) {
  const before = audio.length;
  globalThis.testRender = fail;
  const s = speaker(), reply = createReplyVoice(s.options);
  reply.push('No fallback.'); reply.finish(); await settle();
  assert.deepEqual(s.states, ['caption']);
  assert.equal(audio.length, before);
}
globalThis.testRender = render;
{
  // A failed second sentence must not count as a full audible answer.
  const s = speaker(), reply = createReplyVoice(s.options);
  reply.push('First thought.'); await settle();
  globalThis.testRender = () => null;
  reply.push('Another thought.'); reply.finish();
  audio.at(-1).onended(); await settle();
  assert.deepEqual(s.states, ['speaking', 'caption']);
  globalThis.testRender = render;
}
{
  const s = speaker(), reply = createReplyVoice(s.options), before = calls.length;
  reply.push('<speak>Unexpected.</speak>'); reply.finish(); await settle();
  assert.deepEqual(s.states, ['caption']);
  assert.equal(calls.length, before);
}

for (const reason of ['stop','replace','reclaim','mute','hidden','dispose','disable','timeout','no-start','late-start','error','throw','reject']) {
  playback = reason === 'late-start' ? 'no-start' : reason;
  const s = speaker(), before = audio.length;
  const reply = createReplyVoice(s.options);
  reply.push('The first line.'); reply.push('Do not play this.'); reply.finish(); await settle();
  const first = audio.at(-1), stale = first.onended;
  assert.equal(audio.length, before + 1);
  if (reason === 'stop') reply.stop();
  if (reason === 'reclaim') s.actor.interrupt();
  if (reason === 'replace') {
    const other = speaker(), next = createReplyVoice(other.options);
    next.push('A different reply.'); next.finish(); await settle();
    stale(); reply.stop();
    assert.equal(calls.at(-1).text, 'A different reply.');
    assert.ok(other.actor.talking);
    audio.at(-1).onended();
    assert.deepEqual(other.states, ['speaking', 'done']);
  }
  if (reason === 'mute') s.actor.muted = true;
  if (reason === 'dispose') s.actor.disposed = true;
  if (reason === 'hidden') {
    document.hidden = true;
    document.dispatchEvent(new Event('visibilitychange'));
    document.hidden = false;
  }
  if (reason === 'disable') useNaturalVoice(false);
  if (reason === 'late-start') { time += 6001; first.onplaying(); }
  if (reason === 'error') first.onerror();
  frame(65001); stale?.(); reply.stop(); await settle();
  assert.ok(first.paused && !first.src);
  assert.equal(s.actor.interrupt, null);
  assert.equal(audio.length, before + (reason === 'replace' ? 2 : 1));
  if (!['stop', 'replace'].includes(reason)) assert.equal(s.states.at(-1), 'caption', reason);
  assert.ok(!s.states.includes('done'));
  assert.equal(frames.size, 0);
  useNaturalVoice(true);
}
for (const url of urls) await assert.rejects(readBlob(url));
assert.deepEqual(requests, []);
useNaturalVoice(false);
hooks.deregister();
console.log('PASS neural reply ordering, profile, motion, interruption, release, captions and no OS or network fallback');
