/**
 * Log book (SCR 45): what the visitor has done in each year and over all of them, kept in this
 * browser only (T-4118, Kevin's testing notes, 2026-12-09). The records and their scope are
 * js/logbook.js's header; the screen is logbook-view.js, loaded the first time it opens.
 *
 * A Navigator app (T-2618): see js/nav-rail.js for the fields. Its lane owns this file.
 */
export default {
  id: 'logbook',
  label: 'Log book',
  code: 'SCR 45 · LOG BOOK',
  order: 45,
  icon: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5z"/><path d="M5 19.5A1.5 1.5 0 0 0 6.5 21H19v-3"/><path d="M9 7.5h6M9 11h6"/></svg>',
  load: () => import('./logbook-view.js'),
};
