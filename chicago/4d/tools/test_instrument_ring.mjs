#!/usr/bin/env node
/**
 * T-3939 — the instrument's ring (js/instrument-ring.js). The owner, 2026-11-30: the heading
 * pill at the bottom of the map circle, every round key in a slot "on the ring around connected
 * to the map circle", one more slot for each key that shows, Mute up there too, the theme's
 * colours, and the ring "fully customizable by the user" in Settings; a context key (Window)
 * may hide or show dimmed where it cannot be used.
 *
 *   node tools/test_instrument_ring.mjs
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { RING_KEYS, ringList, ringValue, moveKey, plan, slotAt, dimmable } from '../renderers/web/js/instrument-ring.js';
import { entries } from '../renderers/web/js/strings/index.js';
import es from '../renderers/web/js/strings/es/index.js';

const WEB = path.join(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), 'renderers/web');
const read = (p) => fs.readFileSync(path.join(WEB, p), 'utf8');

// ---- the list a visitor arranges -------------------------------------------------------
{
  const fresh = ringList(null);
  const available = { cameraAvailable: true };
  const all = ringList(null, available);
  assert.deepEqual(all.map((x) => x.id), RING_KEYS.map((k) => k.id), 'every key once, in the default order');
  assert.deepEqual(fresh, all.filter(x => x.id !== 'camera'), 'a scene without a camera offers no placeholder');
  assert.ok(!ringList(['camera']).some(x => x.id === 'camera'), 'a saved order never enables a disabled scene');
  assert.deepEqual(all.filter(x => x.on).map(x => x.id),
    ['fly', 'streets', 'sound', 'expert', 'camera', 'window', 'recenter', 'vr', 'bug']);
  const upgraded = ringList(ringValue(fresh), available);
  assert.deepEqual(upgraded, all, 'a ring saved before the camera gets it by default');
  const custom = ringList(['-camera', 'bug', '-fly', 'streets', 'sound', 'expert', '~window'], available);
  assert.equal(custom[0].id, 'camera');
  assert.equal(custom[0].on, false);
  assert.deepEqual(ringList(ringValue(custom), available), custom, 'turning off the camera shortcut and reordering it persist');
  assert.deepEqual(fresh.filter((x) => x.on).map((x) => x.id), ['fly', 'streets', 'sound', 'expert', 'window', 'recenter', 'vr', 'bug'],
    'a new visitor gets the keys the instrument had, Sound, and Expert mode (T-4118)');
  assert.equal(RING_KEYS.find((k) => k.id === 'fly').when, 'expert', 'T-4118: the fly key waits for Expert mode');
  const older = ringList(['fly', 'streets', 'sound', 'window', 'bug']);
  assert.equal(older[older.findIndex((x) => x.id === 'sound') + 1].id, 'expert', 'a ring stored before the Expert key gets it after Sound, on');
  assert.ok(older.find((x) => x.id === 'expert').on);
  assert.ok(fresh.find((x) => x.id === 'sound').on, 'Sound (mute) is on the ring by default (the owner, 2026-11-30)');
  assert.deepEqual(ringList(ringValue(fresh)), fresh, 'the stored form reads back as the same list');

  const mine = ringList(['bug', '-fly', '~window', 'nonsense', 'bug', '~fly', 'jaunts']);
  assert.deepEqual(mine.filter((x) => ['bug', 'fly', 'window'].includes(x.id)).map((x) => [x.id, x.on, x.dim]),
    [['bug', true, false], ['fly', false, false], ['window', true, true]],
    'the visitor\'s order and switches; an unknown id or a second mention is dropped');
  assert.equal(mine[mine.findIndex((x) => x.id === 'fly') + 1].id, 'streets', 'a key the list never named takes its default place, after the key before it');
  assert.ok(mine.find((x) => x.id === 'jaunts').on, 'an optional key can be put on the ring');
  assert.equal(new Set(mine.map((x) => x.id)).size, fresh.length, 'keys the stored list never named are added once each');
  assert.equal(ringList(['~fly']).find((x) => x.id === 'fly').dim, false, 'only a context key can dim');
  assert.ok(dimmable('window') && dimmable('recenter') && dimmable('vr') && !dimmable('fly') && !dimmable('streets'));
  assert.equal(ringList(['bug'], { bugKey: false }).find((x) => x.id === 'bug').on, false,
    'Report a bug keeps its own switch (T-3743), which wins over the list');
  assert.ok(['-music', '~vr'].every((v) => ringValue(ringList(['-music', '~vr'])).includes(v)), 'off and dimmed are stored as written');

  const moved = moveKey(fresh, 'sound', -1);
  assert.deepEqual(moved.slice(0, 3).map((x) => x.id), ['fly', 'sound', 'streets'], 'up moves a key one place toward the pill');
  assert.equal(moveKey(fresh, 'fly', -1), fresh, 'the first key goes no higher');
  assert.equal(moveKey(fresh, fresh.at(-1).id, 1), fresh, 'the last key goes no lower');
}

// ---- the slots --------------------------------------------------------------------------
{
  const near = (a, b) => Math.abs(a - b) < 1e-9;
  assert.ok(near(slotAt(0, 10).y, -10) && near(slotAt(270, 10).x, -10), 'angle 0 is up and 270 is left, as a compass');
  const geom = { face: 116, key: 28, gap: 4 };
  const pill = { l: -38, r: 38, t: 38, b: 66 };
  const fits = (x, y) => !(x + 18 > pill.l && x - 18 < pill.r && y + 18 > pill.t && y - 18 < pill.b) && y + 14 <= pill.b && y - 14 >= -72;
  const three = plan(3, { ...geom, fits });
  assert.equal(three.slots.length, 3);
  assert.equal(three.orbits.length, 1, 'a few keys take one orbit');
  const r = three.orbits[0].r;
  assert.equal(r, 116 / 2 + 4 + 14, 'the orbit hugs the face: a gap, then the key');
  for (const s of three.slots) assert.ok(fits(s.x, s.y), 'every slot is clear of the pill and the screen');
  for (let i = 1; i < 3; i++) {
    const a = three.slots[i - 1], b = three.slots[i];
    assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= 28 + 4 - 0.01, 'neighbours stand a key and a gap apart');
  }
  assert.ok(three.slots[0].angle > 180 && three.slots[0].angle < 260, 'the first slot is by the pill, on the left');
  const many = plan(7, { ...geom, fits });
  assert.equal(many.orbits.length, 2, 'more keys than the face\'s side holds start a second orbit, further out');
  assert.ok(many.orbits[1].r > many.orbits[0].r);
  assert.equal(plan(1, { ...geom, fits: () => false }).slots.length, 0, 'no room is no slot, never a key off the screen');
}

// ---- words in both languages ------------------------------------------------------------
{
  const ring = entries().filter(([k]) => k.startsWith('ring.'));
  for (const k of RING_KEYS) assert.ok(ring.some(([id]) => id === `ring.key.${k.id}`), `ring.key.${k.id} has a name`);
  const tr = es.sections.ring;
  assert.ok(tr, 'the Spanish table has the ring');
  for (const [k] of ring) assert.ok(tr[k.slice('ring.'.length)], `${k} is in Spanish`);
}

// ---- the page --------------------------------------------------------------------------
{
  const main = read('js/main.js');
  const hud = read('js/hud.js');
  const css = read('css/walk.css');
  assert.match(main, /api\.ring = mountRing\(/, 'main.js mounts the ring');
  assert.match(main, /if \(id === 'sound'\) flipSoundKey\(MUTE_KEYS\.all\)/, 'Sound flips the same level as the Navigator\'s MUTE ALL (T-3571)');
  assert.match(main, /id === 'expert' && api\.researcher\) hud\.say\(t\(api\.researcher\.toggle\(\)/, 'T-4118: the Expert key flips Expert mode');
  assert.match(main, /api\.researcher\?\.onChange\?\.\(paintExpertKey\)/, '…and is lit while it is on, however it was switched');
  const skins = read('css/skins.css');
  assert.match(skins, /#btn-fly:not\(\[aria-pressed="true"\]\)/, 'T-4118: off Expert the fly key shows only to land');
  assert.match(main, /key === 'ring'\) \{\s*api\.ring\?\.apply\(/, 'a Settings change re-lays the ring');
  assert.match(hud, /ringSettings\(\{ doc, after: \$\('s-machine'\),/, 'Settings › Display has the Map ring group, under Appearance, in the simple card too');
  assert.match(hud, /wireToggle\('s-bug-key', 'bugKey'\)/, 'Report a bug keeps its own setting');
  assert.ok(!/id="s-ring"|ring-key/.test(read('index.html')), 'built by script: index.html stays under the year doors\' copy floor');
  assert.match(css, /\.hud-instrument\.is-ringed \.compass-row \{ justify-self: center; margin-top: -20px; \}/, 'the pill sits on the face\'s bottom rim');
  assert.match(css, /--ring-fill: color-mix\(in srgb, var\(--panel-solid/, 'the track is the machine\'s own panel');
  assert.match(css, /--ring-rim: var\(--edge-strong/, '…with the face\'s rim');
  assert.match(css, /\[data-ring-idle\] \{\s*display: inline-grid !important; opacity: \.38/, 'a context key can show dimmed');
}

// An attribute write, even an identical value, schedules the ring's layout.
// Repaint the address as on a walk, then actually turn the readout off and on.
{
  const source = read('js/navigation.js');
  const body = name => source.match(new RegExp('  function ' + name + '\\([\\s\\S]*?\\n  }'))[0];
  const writes = [];
  const key = {
    getAttribute() { return writes.at(-1); },
    setAttribute(name, value) { assert.equal(name, 'aria-pressed'); writes.push(value); },
  };
  const address = { textContent: '' };
  const updateStreet = new Function('streetToggle', 'streetHistoric', `
    let streetVisible, eraState;
    const streetReadout = null, streetModern = null, streetApproach = null;
    const modern = null, streetState = null, year = 1904;
    ${body('setReadout')}
    ${body('setLabel')}
    ${body('paintStreet')}
    return (visible, place) => { streetVisible = visible; eraState = { place }; paintStreet(); };
  `)(key, address);
  updateStreet(true, 'Prairie');
  updateStreet(true, 'Eighteenth');
  assert.equal(address.textContent, 'Eighteenth');
  updateStreet(false);
  updateStreet(false);
  updateStreet(true, 'Prairie');
  assert.deepEqual(writes, ['true', 'false', 'true']);
}

console.log('instrument ring: the list, its slots, its words and the page hold (T-3939)');
