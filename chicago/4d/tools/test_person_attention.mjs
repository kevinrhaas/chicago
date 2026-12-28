// The teen playtest (2026-12-05): the person looked at, or whose card is open, waits for the
// visitor and goes on afterwards (renderers/web/js/person-attention.js).
//
//   node tools/test_person_attention.mjs
import assert from 'node:assert/strict';
import { createPersonAttention, LOOK_HOLD_S, LET_GO_S } from '../renderers/web/js/person-attention.js';

let t = 0;
const log = [];
const free = new Set(['murphy', 'hogan', 'glessner']);   // people the day engine can hold
const attend = (id) => {
  if (!free.has(id)) return null;
  free.delete(id); log.push(`hold ${id}`);
  return () => { free.add(id); log.push(`go ${id}`); };
};
const faced = [];
const at = createPersonAttention({ attend, face: (id) => faced.push(id), now: () => t });

// A glance is not a stop: only a look held a moment, from near by.
at.update({ looked: 'murphy', lookedM: 3 });
assert.deepEqual(at.held, []);
t += LOOK_HOLD_S / 2; at.update({ looked: 'murphy', lookedM: 3 });
assert.deepEqual(at.held, []);
t += LOOK_HOLD_S; at.update({ looked: 'murphy', lookedM: 3 });
assert.deepEqual(at.held, ['murphy'], 'looked at a moment: he stops');
t += 0.25; at.update({ looked: 'murphy', lookedM: 3 });
assert.ok(faced.includes('murphy'), 'and keeps facing the visitor');

// Looking away: he waits a little, then goes on.
t += 0.25; at.update({ looked: null });
assert.deepEqual(at.held, ['murphy']);
t += LET_GO_S + 0.1; at.update({ looked: null });
assert.deepEqual(at.held, []);
assert.deepEqual(log, ['hold murphy', 'go murphy']);

// Too far to be talking to: no stop.
log.length = 0;
at.update({ looked: 'hogan', lookedM: 40 }); t += 2; at.update({ looked: 'hogan', lookedM: 40 });
assert.deepEqual(at.held, []);

// A card open holds at once, and as long as it is open.
at.update({ carded: 'hogan' });
assert.deepEqual(at.held, ['hogan']);
t += 60; at.update({ carded: 'hogan' });
assert.deepEqual(at.held, ['hogan']);
// Clicking another person: the new one waits, the first goes on after the grace.
at.update({ carded: 'glessner' });
assert.deepEqual(at.held.sort(), ['glessner', 'hogan']);
t += LET_GO_S + 0.1; at.update({ carded: 'glessner' });
assert.deepEqual(at.held, ['glessner']);

// Followed: never held, and let go at once if they were.
at.update({ carded: 'glessner', following: 'glessner' });
assert.deepEqual(at.held, []);
// Flying: nobody is held.
at.update({ carded: 'hogan', flying: true });
assert.deepEqual(at.held, []);

// Someone the day engine cannot hold (a jaunt's staged figure, a driver) is asked again later,
// never an error.
at.update({ carded: 'staged-host' });
assert.deepEqual(at.held, []);

// clear() gives everyone back.
at.update({ carded: 'hogan' });
at.clear();
assert.deepEqual(at.held, []);
assert.ok(free.has('hogan') && free.has('murphy') && free.has('glessner'), 'everyone given back');

// T-4322 (H37): a look alone asks the day engine with { look: true }, a card with { look: false };
// one the day engine keeps in their chat (release.inTalk()) is not turned to the visitor; a card
// opened for someone held by a look holds them again, as a card holds.
{
  let u = 0;
  const asked = [], turned = [];
  const talking = new Set(['frances']);
  const hold = (id, o = {}) => {
    asked.push([id, !!o.look]);
    const release = () => asked.push([id, 'go']);
    if (o.look && talking.has(id)) release.inTalk = () => talking.has(id);
    return release;
  };
  const att = createPersonAttention({ attend: hold, face: (id) => turned.push(id), now: () => u });
  att.update({ looked: 'frances', lookedM: 4 }); u += LOOK_HOLD_S + 0.05; att.update({ looked: 'frances', lookedM: 4 });
  assert.deepEqual(asked, [['frances', true]], 'a look asks with look: true');
  u += 0.25; att.update({ looked: 'frances', lookedM: 4 });
  assert.deepEqual(turned, [], 'kept in her chat: not turned to the visitor');
  talking.delete('frances');
  u += 0.25; att.update({ looked: 'frances', lookedM: 4 });
  assert.deepEqual(turned, ['frances'], 'her chat over, she is faced as before');
  u += 0.25; att.update({ looked: 'frances', lookedM: 4, carded: 'frances' });
  assert.deepEqual(asked, [['frances', true], ['frances', 'go'], ['frances', false]], 'a card opened for her: held again as a card holds');
  att.clear();
}

console.log('test_person_attention: ok');
