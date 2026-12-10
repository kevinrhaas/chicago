/**
 * Go to (SCR 12): the Welcome card's destination search, lent to the device (DESIGN §07,
 * T-2630). T-4118 (Kevin, 2026-12-09): its own key on the rail, beside Jaunts and Roam, where
 * it was a segment of Jaunts. G, Home's Go to and a link (?nav=goto) open it.
 *
 * A Navigator app (T-2618): see js/nav-rail.js for the fields. Its lane owns this file.
 */
export default {
  id: 'goto',
  label: 'Go to',
  code: 'SCR 12 · GO TO',
  order: 12,
  icon: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.4"/></svg>',
  load: () => import('./jaunts-view.js').then((m) => m.goto),
};
