/**
 * year-hop.js — a jaunt's jump to another year, flashed on the arrival's odometer.
 *
 * The teen playtest, 2026-12-05, on Chicago's First Murder hopping 1812 → 1804 → 1811 → 1812:
 * "Best 'time machine' moment, but it happens quietly" — only the chip's year changed. So when a
 * stop is dated in another year, the year rolls over on the same flip tiles the arrival's
 * odometer uses (walk.css .arrival-digit), for a moment over the town, and is gone: the whole
 * flash is HOP_MS, under a second and a half. Reduced motion shows the year standing still, for
 * the same moment, with no roll and no fade. It takes no input and covers nothing for long.
 */
import { t } from './strings/index.js';
import './strings/time-nav.js';
import { reducedMotion } from './motion.js';

/** The whole flash (ms): the roll, a beat on the new year, the fade. */
export const HOP_MS = 1400;
const ROLL_MS = 760, FADE_MS = 260;

/** The years the odometer shows on its way from `from` to `to`, `count` frames, eased out. Pure. */
export function hopYears(from, to, count = 8) {
  const a = Number(from), b = Number(to);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return [];
  const out = [];
  for (let i = 1; i <= count; i++) {
    const k = i / count, y = Math.round(a + (b - a) * (1 - (1 - k) ** 3));
    if (out.at(-1) !== y) out.push(y);
  }
  if (out.at(-1) !== b) out.push(b);
  return out;
}

function tiles(doc, host, year, animate) {
  const text = String(year).padStart(4, '0').slice(-4);
  if (!host.children.length) {
    for (let i = 0; i < 4; i++) {
      const digit = doc.createElement('span');
      digit.className = 'arrival-digit';
      digit.innerHTML = '<span class="arrival-digit-half arrival-digit-top"><span></span></span>'
        + '<span class="arrival-digit-half arrival-digit-bottom"><span></span></span>'
        + '<span class="arrival-digit-half arrival-digit-flap"><span></span></span>';
      host.append(digit);
    }
  }
  [...host.children].forEach((digit, i) => {
    const char = text[i];
    if (digit.dataset.value === char) return;
    const old = digit.dataset.value ?? char;
    digit.dataset.value = char;
    digit.querySelectorAll('.arrival-digit-top span, .arrival-digit-bottom span').forEach((s) => { s.textContent = char; });
    digit.querySelector('.arrival-digit-flap span').textContent = old;
    if (animate) { digit.classList.remove('is-flipping'); void digit.offsetWidth; digit.classList.add('is-flipping'); }
  });
}

/**
 * Flash the hop from year `from` to year `to`. Returns a function that takes it away at once,
 * or null when there is nothing to show (the same year, not a year, no page). One at a time:
 * a second hop replaces the first.
 */
let current = null;
export function showYearHop(from, to, { doc = globalThis.document, reduced = () => reducedMotion() } = {}) {
  const a = String(from ?? ''), b = String(to ?? '');
  if (!doc?.body || !/^\d{4}$/.test(a) || !/^\d{4}$/.test(b) || a === b) return null;
  current?.();
  const still = !!reduced();
  const win = doc.defaultView ?? globalThis;
  const el = doc.createElement('div');
  el.className = 'year-hop'; el.dataset.motion = still ? 'still' : 'roll';
  el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite');
  const said = doc.createElement('span'); said.className = 'visually-hidden'; said.textContent = t('timenav.hopSaid', { from: a, to: b });
  const label = doc.createElement('p'); label.className = 'year-hop-k'; label.textContent = t('timenav.hop'); label.setAttribute('aria-hidden', 'true');
  const year = doc.createElement('div'); year.className = 'arrival-year year-hop-year'; year.setAttribute('aria-hidden', 'true');
  el.append(said, label, year);
  doc.body.append(el);
  const timers = [];
  const wait = (fn, ms) => timers.push(win.setTimeout(fn, ms));
  if (still) tiles(doc, year, b, false);
  else {
    tiles(doc, year, a, false);
    const steps = hopYears(a, b, 8);
    steps.forEach((y, i) => wait(() => tiles(doc, year, y, true), 60 + (ROLL_MS / steps.length) * i));
    wait(() => el.classList.add('year-hop-out'), HOP_MS - FADE_MS);
  }
  const done = () => { timers.forEach((id) => win.clearTimeout(id)); el.remove(); if (current === done) current = null; };
  wait(done, HOP_MS);
  current = done;
  return done;
}
