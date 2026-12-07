/** T-2664 — the Field Check's offer on Home and the one-time hints after it (design doc
 * section 11: "It offers itself once after the first landing on a device"; "Contextual hints
 * after the tour are one-time only: first Jaunt, first Jump, first Reconstructed building";
 * T-3445: first Interact key, first Follow).
 * Each hint is 14 words or fewer, like a bubble (tools/test_tour_offer.mjs holds it). */
import { register } from './index.js';

export default register('tour', {
  // Teen playtest, 2026-12-05: eleven steps took a first-time visitor about three minutes.
  offer: 'First time? Take the 3-minute tour',
  'hint.jaunt': 'Listen to each stop, or read it, then press Next stop.',
  'hint.jump': 'Another year, the same city. Jump takes you back any time.',
  'hint.reconstructed': 'Reconstructed means no record shows this building. We placed it, and say so.',
  // T-3445: the Interact key's first offer, and the first Follow.
  'hint.interact': 'Interact works what is in reach. Tap it, or press R.',
  'hint.follow': 'Following. Any move of your own lets them go.',
});
