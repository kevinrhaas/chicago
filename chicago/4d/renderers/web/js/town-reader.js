/**
 * town-reader.js — the 3-D town told in words, for a screen reader (T-4165, A3).
 *
 * The town is a WebGL canvas and its floating name cards are drawn in WebGL too, so a screen
 * reader heard one picture named for its year and nothing of what stood round the visitor
 * (docs/ACCESSIBILITY.md, "The one thing that cannot be read aloud"). Home's "You are at" and
 * "Right in front of you" said it, but only while Home was open and only on request.
 *
 * So this keeps one sentence of what is around the visitor, and:
 *   - writes it into the canvas's description (`aria-describedby`), so focusing the town reads
 *     where you are, what is in front of you and the named people you can see;
 *   - says it once, politely, when the visitor comes to rest after walking DESCRIBE_MOVE_M or
 *     turning DESCRIBE_TURN_DEG, so walking with the arrows is followed in words. A sighted
 *     visitor hears nothing: the words go to a live region no screen shows.
 * Settings › Display › Describe the town turns the spoken line off (the description stays).
 * Kept at `chicago4d.describeTown` ('on', the default, or 'off').
 *
 * `describeTown` is pure, for tools/test_town_reader.mjs.
 */
import { announce } from './a11y-announce.js';

export const DESCRIBE_KEY = 'chicago4d.describeTown';
export const DESCRIBE_CHOICES = Object.freeze(['on', 'off']);
export const DESCRIBE_LABELS = Object.freeze({ on: 'On', off: 'Off' });
export const DESCRIBE_MOVE_M = 6;
export const DESCRIBE_TURN_DEG = 40;
export const REST_S = 1.2;
const PEOPLE_MAX = 4;

const listeners = new Set();
let choice = null;
function store() { try { return globalThis.localStorage ?? null; } catch { return null; } }
export function describeChoice() {
  if (choice === null) {
    let v = null;
    try { v = store()?.getItem?.(DESCRIBE_KEY) ?? null; } catch { v = null; }
    choice = v === 'off' ? 'off' : 'on';
  }
  return choice;
}
export function setDescribe(next) {
  choice = next === 'off' ? 'off' : 'on';
  try { store()?.setItem?.(DESCRIBE_KEY, choice); } catch { /* private mode */ }
  for (const fn of listeners) fn(choice);
  return choice;
}
export function onDescribeChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }

/** Where a card stands across the screen, in words: its x in -1..1 (left to right). */
export function sideOf(x) { return x < -0.33 ? 'to your left' : x > 0.33 ? 'to your right' : 'ahead'; }

/**
 * One sentence. `place` ("Lake Street"), `facing` ("facing north-west", where.js facingWords), `front` ({ name, distance }
 * words) or null, `people` [{ name, x, distance }] the name cards in view, nearest first.
 */
export function describeTown({ place = '', facing = '', front = null, people = [] } = {}) {
  const parts = [];
  const here = [place, facing].filter(Boolean).join(', ');
  if (here) parts.push(`${here.charAt(0).toUpperCase()}${here.slice(1)}.`);
  parts.push(front?.name ? `In front of you: ${front.name}${front.distance ? `, ${front.distance}` : ''}.` : 'No building close in front of you.');
  const seen = people.filter((p) => p?.name).slice(0, PEOPLE_MAX);
  if (seen.length) {
    const said = seen.map((p) => `${p.name} ${sideOf(p.x)}`);
    const more = people.length - seen.length;
    parts.push(`People you can see: ${said.join('; ')}${more > 0 ? `; and ${more} more` : ''}.`);
  }
  return parts.join(' ');
}

/**
 * The live part. `pose()` → { e, n, bearingDeg }; `words()` → describeTown's input for now.
 * Call `tick(dt)` from the frame loop; it does its work at most four times a second.
 */
export function createTownReader({ canvas, pose, words, doc = globalThis.document, say = announce, choice = describeChoice }) {
  let desc = doc?.getElementById?.('view-now');
  if (!desc && doc?.body) {
    desc = doc.createElement('p');
    desc.id = 'view-now';
    desc.className = 'visually-hidden';
    doc.body.append(desc);
  }
  if (canvas && desc) canvas.setAttribute('aria-describedby', desc.id);
  let acc = 0, rest = 0, last = null, said = null, text = '';
  const turned = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
  function refresh() {
    try { text = describeTown(words()); } catch { return text; }
    if (desc && desc.textContent !== text) desc.textContent = text;
    return text;
  }
  return {
    tick(dt) {
      acc += dt;
      if (acc < 0.25) return;
      const step = acc; acc = 0;
      const p = pose?.();
      if (!p || !Number.isFinite(p.e)) return;
      const moving = last && (Math.hypot(p.e - last.e, p.n - last.n) > 0.15 || turned(p.bearingDeg, last.bearingDeg) > 2);
      last = { ...p };
      rest = moving ? 0 : rest + step;
      if (rest < REST_S) return;
      refresh();
      if (!said) { said = { ...p }; return; }   // the arrival is announced by the boot itself
      const far = Math.hypot(p.e - said.e, p.n - said.n) >= DESCRIBE_MOVE_M || turned(p.bearingDeg, said.bearingDeg) >= DESCRIBE_TURN_DEG;
      if (!far) return;
      said = { ...p };
      if (choice() === 'on' && text) say(text);
    },
    /** The sentence now, written to the canvas's description. */
    describe: refresh,
    get text() { return text; },
  };
}
