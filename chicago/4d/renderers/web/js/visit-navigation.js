// T-4808. On installed iOS, make a confirmed transfer a reload at the
// destination URL. A normal navigation can keep the entire departed town
// alive in the back/forward cache while the next one is being built.
export function navigateVisit(href, win = globalThis) {
  if (win.navigator?.standalone === true) {
    const target = new URL(href, win.document.baseURI);
    if (target.origin === win.location.origin && visit(target) !== visit(win.location)) {
      try {
        win.history.pushState(null, '', target.href);
      } catch {
        return win.location.assign(href); // history disabled or rate limited
      }
      return win.location.reload();
    }
  }
  return win.location?.assign(href);
}

// A reload after pushState can leave Back and Forward within the same
// document. Rebuild when crossing visits, never for Navigator or hash changes.
// The 1893 districts share /walk/ and differ by the year parameter.
function visit(loc) {
  return loc.pathname + '?' + (new URLSearchParams(loc.search).get('year') ?? '');
}

export function watchVisitHistory(win = globalThis) {
  if (win.navigator?.standalone !== true) return;
  const loaded = visit(win.location);
  win.addEventListener('popstate', () => {
    if (visit(win.location) !== loaded) win.location.reload();
  });
}
