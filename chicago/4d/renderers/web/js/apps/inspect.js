/**
 * Inspect (SCR 03): the building dossier (§08). Contextual: it slides in under Jaunts.
 *
 * A Navigator app (T-2618): see js/nav-rail.js for the fields. Its lane owns this file.
 */
export default {
  id: 'inspect',
  label: 'Inspect',
  code: 'SCR 03 · INSPECT',
  order: 20,
  // T-3897: in the simple Navigator Inspect has no icon of its own: E, a tap or the key that
  // names what you look at opens it. Expert mode puts the icon back.
  expert: true,
  icon: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3"/><path d="M12 11v5"/><path d="M12 8h.01"/></svg>',
  // A building is selected, or one is under the reticle within 40 m; it stays 300 ms after
  // the target is lost, so a glance away does not make it flicker (QA-07).
  // §14: the first time a target appears, the scene's summaries are fetched, once (T-2638).
  when: (ctx) => {
    if (ctx.nearby?.view) return true;
    const on = !!(ctx.selected || ctx.target);
    if (on) void ctx.actions?.inspectSummaries?.();
    return on;
  },
  linger: 300,
  // The Overview front page (T-2638, §08 M7), loaded on first open. The building card stays
  // the full record, opened from it, until the Inspect tabs land (T-2639).
  load: () => import('./inspect-view.js'),
};
