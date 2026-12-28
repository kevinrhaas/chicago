#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-4301 (People H15): the timed sounds that ship with the app for the recordings of the town's
 * own people (data/lips/, renderers/web/js/human-lip-timings.js, tools/build_lip_timings.mjs).
 *
 *   - every file is one of LIP_SETS and every line in it reads as a track;
 *   - a line's times survive being written and read to half a hundredth of a second;
 *   - the reader fetches a set once, gives a line's track by its recording's SHA-256, and gives
 *     none (the mouth then follows the voice's loudness) for a recording it does not know, a set
 *     without a file, a fetch that fails, and with `?lips=loudness`;
 *   - a jaunt's host and a person telling their story aloud (street-talk.js) both take it: jaw
 *     and lips by the sounds with a track, by loudness without;
 *   - the narrator's clip, which opens a jaunt, brings the set in before a host speaks.
 *
 * Whether the times are right is measured when they are built, against the recordings (they are on
 * the media host, not here) and a second listener; tools/test_lip_alignment.mjs measures the
 * aligner on speech whose times are known.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';
const here = new URL('../', import.meta.url), threeURL = new URL('renderers/web/vendor/three-0.185.1/three.module.js', here).href;
registerHooks({ resolve: (s, c, next) => (s === 'three' ? { url: threeURL, shortCircuit: true } : next(s, c)) });
const { checkLips, encodeTiming } = await import('./build_lip_timings.mjs');
const { createLipTimings, decodeTiming, lipMode, LIP_SETS } = await import(new URL('renderers/web/js/human-lip-timings.js', here));
const { timingTrack } = await import(new URL('renderers/web/js/human-visemes.js', here));
const { createJauntHosts } = await import(new URL('renderers/web/js/jaunt-hosts.js', here));

const { bad, lines, sets } = checkLips();
assert.deepEqual(bad, [], 'every line of data/lips reads as a track');
assert(lines >= 600 && sets === LIP_SETS.length, `${lines} lines in ${sets} sets`);
console.log(`PASS ${lines} lines in ${sets} sets, every one a track`);

{
  const { lines: known } = JSON.parse(fs.readFileSync(new URL('tools/fixtures/timed-lines-h15-synthetic.json', here)));
  const line = Object.values(known).find(l => l.timing.lang === 'en').timing, sounds = ['SIL'];
  const text = encodeTiming([...line.phones, [line.phones.at(-1)[1] + 1.5, line.phones.at(-1)[1] + 2.4, 'AA1']], sounds);
  const a = timingTrack({ ...line, phones: line.phones }), b = timingTrack(decodeTiming(text, sounds));
  assert(!b.error, b.error);
  assert.equal(b.closures.length, a.closures.length);
  a.closures.forEach((t, i) => assert(Math.abs(b.closures[i] - t) <= .0051, `closure ${i}: ${t} read as ${b.closures[i]}`));
  assert(Math.abs(b.duration - a.duration - 2.4) < .011, 'a long pause and a long sound keep their lengths');
  assert.equal(decodeTiming('A', sounds), null); assert.equal(decodeTiming('?A', sounds), null); assert.equal(decodeTiming('', sounds), null);
  console.log('PASS written and read again, a line\'s closures are within 5 ms of where they were');
}

const base = new URL('data/', here), set = 'glessner-household-tour';
const file = JSON.parse(fs.readFileSync(new URL(`lips/${set}.json`, base))), sha = Object.keys(file.lines)[0];
let asked = [];
const fetcher = async (url) => { asked.push(String(url)); return { ok: fs.existsSync(url), json: async () => JSON.parse(fs.readFileSync(url)) }; };
const clip = { jaunt: set, sha256: sha, file: 'narration/x.mp3', speaker: 'host' };
{
  const t = createLipTimings({ base, fetcher, mode: 'timed' });
  assert.equal(t.track(clip), null, 'not in yet: loudness serves');
  await t.prepare(clip); await t.prepare({ ...clip });
  const track = t.track(clip);
  assert(track && track.reviewed === false && track.source === 'aligned' && track.closures.length > 5);
  assert.equal(t.track(clip), track, 'read once'); assert.equal(asked.length, 1, 'fetched once');
  assert.equal(t.track({ ...clip, sha256: 'f'.repeat(64) }), null, 'a new recording of the line has no timing until one is built');
  assert.equal(t.track({ ...clip, jaunt: 'great-fire' }), null); assert.equal(asked.length, 1, 'a set with no file is not asked for');
  const own = { ...clip, timing: { lang: 'en', reviewed: true, phones: [[.1, .2, 'M']] } };
  assert.equal(t.track(own).reviewed, true, 'a timing reviewed in the index comes first');
  const off = createLipTimings({ base, fetcher, mode: 'loudness' });
  await off.prepare(clip); assert.equal(off.track(own), null); assert.equal(asked.length, 1, 'switched off, nothing is fetched');
  const lost = createLipTimings({ base, fetcher: async () => { throw Error('offline'); }, mode: 'timed' });
  await lost.prepare(clip); assert.equal(lost.track({ ...clip }), null);
  assert.equal(lipMode(''), 'timed'); assert.equal(lipMode('?year=1904&lips=loudness'), 'loudness'); assert.equal(lipMode('?lips=x'), 'timed');
  console.log('PASS the reader: one fetch a set, a track by its recording, loudness for anything else and with ?lips=loudness');
}

/** A mouth that keeps what it was told. */
const mouth = () => ({ said: [], posed: 0, say(level, o) { this.said.push([level, !!o?.exact]); }, articulate() { this.posed++; }, hush() { this.said.push([null, false]); } });
{
  const t = createLipTimings({ base, fetcher, mode: 'timed' }), m = mouth();
  const actor = { e: 0, n: 6, heading: 0, setState() {}, place() {}, life: { attend() {} }, actions: { greet() {}, setTalk() {}, mouth: m } };
  let cue = null;
  const hosts = createJauntHosts({ humans: { get: id => (id === 'host' ? actor : null) }, router: null, visitor: () => ({ e: 0, n: 10 }), eye: () => null, cue: () => cue, lips: t });
  hosts.sync([{ person: 'host', local_e: 0, local_n: 6 }], { stand: { e: 0, n: 10 }, arrived: true });
  cue = { clip: { ...clip, sha256: 'a', speaker: 'narrator' }, t: 0, latency: 0 };
  asked = [];
  hosts.update(.02); hosts.speak({ speaker: 'narrator', level: .4 });
  assert.equal(asked.length, 1, 'the narrator\'s clip asks for the set'); assert.equal(m.posed, 0, 'and moves nobody');
  await t.prepare(clip);
  for (let i = 0; i < 100; i++) { cue = { clip, t: i * .02, latency: 0 }; hosts.update(.02); hosts.speak({ speaker: 'host', level: .4 }); }
  assert.equal(m.posed, 100, 'the first host is timed from the first frame'); assert(m.said.slice(-100).every(s => s[1]));
  cue = { clip: { ...clip, sha256: 'b' }, t: 0, latency: 0 };
  hosts.update(.02); hosts.speak({ speaker: 'host', level: .4 });
  assert.deepEqual(m.said.at(-1), [.4, false], 'a recording without a timing: the voice\'s loudness');
  console.log('PASS a host\'s lips follow the shipped timings from the first frame, and loudness where there are none');
}
{
  const street = fs.readFileSync(new URL('renderers/web/js/street-talk.js', here), 'utf8'), main = fs.readFileSync(new URL('renderers/web/js/main.js', here), 'utf8');
  assert(/lipDriver\.drive\(a\.actions\?\.mouth/.test(street) && /lipDriver\.reset\(\)/.test(street));
  assert.equal((main.match(/lips: lipTimings\(\)/g) ?? []).length, 2, 'main.js hands the timings to the jaunts\' hosts and to the street');
  console.log('PASS the street and the jaunts are both handed the timings');
}
