// SPDX-License-Identifier: GPL-3.0-or-later
// T-4512..4514, T-4517..4518. Only the 1835 development experiment imports this.
// The walker supplies an eye each frame. Never feed the rendered pose back to the walker.
import { deckGroundHeight, insideDeck } from './deck-surface.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(v, hi));
const turn = angle => Math.atan2(Math.sin(angle), Math.cos(angle));
const mix = (a, b, k) => a + (b - a) * k;

// Length behind the eye (m), side offset (m), elevation of the arm (rad),
// downward framing adjustment (rad), change from the visitor's vertical FOV (deg).
const VIEWS = {
  first:    [0,    0,    0,    0,     0],
  shoulder: [2.10, 0.56, 0.04, 0.12, -4],
  close:    [3.15, 0.25, 0.14, 0.10, -3],
  follow:   [5,    0,    0.25, 0.06, -2],
  high:     [8,    0,    0.51, 0.04, -5],
  orbit:    [6,    0,    0.30, 0.08, -6],
};
