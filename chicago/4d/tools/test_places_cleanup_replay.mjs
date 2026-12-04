import assert from 'node:assert/strict';
import { createCleanupReplay } from '../renderers/web/js/places-cleanup-replay.js';

const sourceSha256 = 'a'.repeat(64);
const entries = [
  { id: 'round-table', category: 'Tables', hasOriginal: true },
  { id: 'lounge-chair', category: 'Seats', hasOriginal: true },
  { id: 'side-table', category: 'Tables', hasOriginal: true },
  { id: 'keyboard', category: 'Checkout' },
];
const rendered = [];
const changes = [];
const replay = createCleanupReplay({ entries, sourceSha256, render: (frame) => rendered.push(frame) });
const unsubscribe = replay.subscribe((frame) => changes.push(frame));
const plan = { version: 1, sourceSha256, decisions: { 'lounge-chair': 'keep', 'side-table': 'remove' } };

assert.equal(replay.state.status, 'idle');
assert.equal(replay.state.choices, null);
replay.start(plan);
const source = replay.state.choices;
assert.deepEqual(source, { 'round-table': 'keep', 'lounge-chair': 'keep', 'side-table': 'keep', keyboard: 'refine' });
assert.equal(replay.state.phase, 'intro');
assert.equal(rendered.length, 1);
assert.ok(Object.isFrozen(source));

replay.advance(0.25);
assert.equal(replay.state.time, 0.25);
assert.equal(rendered.length, 1, 'the renderer only needs scene and status changes');
assert.equal(changes.length, 2, 'subscribers can still show elapsed time');
replay.advance(0.75);
assert.equal(replay.state.focus, entries[0]);
assert.equal(replay.state.phase, 'before');
assert.equal(replay.state.decision, 'refine', 'unselected objects default to refinement');
assert.equal(replay.state.choices, source);
replay.advance(0.5);
assert.equal(replay.state.completed, 1);
assert.equal(replay.state.choices['round-table'], 'refine');
assert.equal(replay.state.phase, 'after');
assert.equal(replay.state.group, 'Tables');

replay.pause();
assert.equal(replay.state.status, 'paused');
assert.equal(replay.advance(5).time, 1.5);
replay.seek(2.25);
assert.equal(replay.state.focus, entries[2], 'groups follow their first appearance and retain catalog order');
assert.equal(replay.state.phase, 'before');
assert.equal(replay.state.choices['side-table'], 'keep');
replay.resume();
replay.advance(0.5);
assert.equal(replay.state.choices['side-table'], 'remove');
assert.equal(replay.state.completed, 2);
replay.advance(0.75);
assert.equal(replay.state.focus, entries[1]);
assert.equal(replay.state.decision, 'keep');
assert.equal(replay.state.group, 'Seats');

plan.decisions['side-table'] = 'refine';
replay.advance(100);
assert.equal(replay.state.status, 'complete');
assert.equal(replay.state.time, replay.state.duration);
assert.equal(replay.state.completed, 4);
assert.deepEqual(replay.state.choices,
  { 'round-table': 'refine', 'lounge-chair': 'keep', 'side-table': 'remove', keyboard: 'refine' },
  'the saved replay is independent of later plan edits');
replay.seek(1.25);
assert.equal(replay.state.status, 'paused');
assert.equal(replay.state.focus, entries[0]);
assert.deepEqual(replay.state.choices, source, 'scrubbing rebuilds the source variants and preceding decisions');
replay.restart();
assert.equal(replay.state.status, 'playing');
assert.equal(replay.state.time, 0);
assert.deepEqual(replay.state.choices, source);

const prior = replay.state;
assert.throws(() => replay.start({ ...plan, sourceSha256: 'b'.repeat(64) }), /MatterPak source/);
assert.throws(() => replay.start({ ...plan, decisions: { stool: 'refine' } }), /Invalid cleanup decision/);
assert.throws(() => replay.start({ ...plan, decisions: { keyboard: 'old' } }), /Invalid cleanup decision/);
assert.throws(() => replay.start({ ...plan, decisions: { keyboard: 'keep' } }), /Original scan object is unavailable/);
assert.equal(replay.state, prior, 'rejected plans leave the current preview untouched');
unsubscribe();
replay.exit();
assert.equal(replay.state.status, 'idle');
assert.equal(replay.state.choices, null);
assert.equal(rendered.at(-1), replay.state, 'the renderer can restore the pre-replay visit');
assert.equal(replay.advance(1), replay.state);
assert.notEqual(changes.at(-1).status, 'idle');

const furnished = Array.from({ length: 148 }, (_, i) => ({
  id: 'furnishing-' + i, category: i % 2 ? 'Shelving' : 'Seating', hasOriginal: true,
}));
const walkthrough = createCleanupReplay({ sourceSha256, entries: furnished });
walkthrough.start({ version: 1, sourceSha256, decisions: { 'furnishing-0': 'remove' } });
assert.ok(walkthrough.state.duration >= 60 && walkthrough.state.duration <= 90);
assert.ok(Object.values(walkthrough.state.choices).every((choice) => choice === 'keep'),
  'all source furnishings appear at time zero, including the one marked for removal');
const midpoint = walkthrough.state.duration * 0.57;
const midway = walkthrough.advance(midpoint);
assert.equal(midway.choices['furnishing-0'], 'remove');
assert.ok(Object.values(midway.choices).some((choice) => choice === 'refine'),
  'the preview applies default refinements as the replay progresses');
walkthrough.seek(walkthrough.state.duration);
assert.equal(Object.values(walkthrough.state.choices).filter((choice) => choice === 'refine').length, 147);
const scrubbed = walkthrough.seek(midpoint);
assert.equal(scrubbed.phase, midway.phase);
assert.equal(scrubbed.focus, midway.focus);
assert.deepEqual(scrubbed.choices, midway.choices, 'scrubbing back reconstructs the same mixed source and refined frame');

console.log('Places cleanup replay passed');
