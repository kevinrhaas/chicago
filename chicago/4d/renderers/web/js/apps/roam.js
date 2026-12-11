/**
 * Roam (SCR 14): pocket the Navigator and wander; in 1871, the three roams (T-3863).
 * T-4118 (Kevin, 2026-12-09): its own key on the rail, where it was Jaunts' Free roam segment.
 *
 * A Navigator app (T-2618): see js/nav-rail.js for the fields. Its lane owns this file.
 */
export default {
  id: 'roam',
  label: 'Roam',
  code: 'SCR 14 · ROAM',
  order: 14,
  icon: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/></svg>',
  load: () => import('./jaunts-view.js').then((m) => m.roam),
};
