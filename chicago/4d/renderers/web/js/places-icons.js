const paths = {
  original: 'M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5M7 12l5-3 5 3-5 3z',
  tidied: 'm4 19 8-8 3 3-8 8zm9-12 1-4 1 4 3 1-3 1-1 3-1-3-3-1zm6 7 1-2 1 2 2 1-2 1-1 2-1-2-2-1z',
  empty: 'm3 8 9-5 9 5v10l-9 4-9-4zm0 0 9 5 9-5m-9 5v9',
  restored: 'M6 12V7a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v5M4 12h3v3h10v-3h3v7H4zm2 7v2m12-2v2',
  expand: 'M9 3H3v6m0-6 7 7m5 11h6v-6m0 6-7-7',
  compact: 'M3 10h7V3m0 7L3 3m18 11h-7v7m0-7 7 7',
  add: 'M12 5v14M5 12h14',
  export: 'M12 3v12m-4-4 4 4 4-4M4 15v5h16v-5',
};

export function placeIcon(name) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.classList.add('place-icon');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', paths[name]);
  svg.append(path);
  return svg;
}
