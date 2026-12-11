/**
 * Pack (SCR 47): things the visitor picks up in town, and what each can be used for (T-4118,
 * Kevin's testing notes, 2026-12-09). The items and the scope of this first version are
 * js/pack-items.js's header; the screen is pack-view.js, loaded the first time it opens.
 *
 * A Navigator app (T-2618): see js/nav-rail.js for the fields. Its lane owns this file.
 */
export default {
  id: 'pack',
  label: 'Pack',
  code: 'SCR 47 · PACK',
  order: 47,
  icon: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6V4.8A1.8 1.8 0 0 1 10.8 3h2.4A1.8 1.8 0 0 1 15 4.8V6"/><rect x="4" y="6" width="16" height="15" rx="3"/><path d="M4 11.5h16"/><path d="M10.5 11.5v2h3v-2"/></svg>',
  load: () => import('./pack-view.js'),
};
