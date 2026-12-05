import { placeIcon } from './places-icons.js';

/** The Places-only controls stay with the Navigator when another app opens. */
export function placeModes({ root, navigatorUi, editor, record, spanish = false }) {
  const modes = spanish ? ['Escaneado', 'Ordenado', 'Vaciado', 'Restaurado'] : ['Scanned', 'Tidied', 'Emptied', 'Restored'];
  const values = ['original', 'tidied', 'empty', 'restored'];
  const group = document.createElement('nav');
  group.className = 'place-mode-rail';
  group.setAttribute('aria-label', spanish ? 'Vistas del lugar' : 'Place views');
  let preference = '';
  try { preference = localStorage.getItem('chicago4d.places.navigator.width') || ''; } catch {}
  const width = document.createElement('button');
  width.type = 'button'; width.className = 'place-width';
  width.setAttribute('aria-controls', root.id);
  const buttons = values.map((mode, index) => {
    const button = document.createElement('button');
    button.type = 'button'; button.dataset.placeMode = mode; button.append(placeIcon(mode), document.createTextNode(modes[index]));
    button.onclick = async () => {
      if (document.querySelector('dialog[open]')) return;
      await navigatorUi.select('place-cleanup', {focus: true});
      navigatorUi.open();
      editor.chooseView(mode);
    };
    group.append(button);
    return button;
  });
  const credit = document.createElement('small');
  credit.textContent = record.source.credit;
  credit.title = [record.source.credit, record.source.license].filter(Boolean).join(' · ');
  group.append(credit, width);
  root.querySelector('.nav-body').before(group);
  const narrow = matchMedia('(max-width: 620px)');
  function paintWidth(wide) {
    const label = wide ? (spanish ? 'Compactar el navegador' : 'Compact Navigator')
      : (spanish ? 'Ampliar el navegador' : 'Expand Navigator');
    width.title = label;
    width.setAttribute('aria-label', label);
    width.setAttribute('aria-expanded', String(wide));
    width.replaceChildren(placeIcon(wide ? 'compact' : 'expand'));
  }
  let browsing = false;
  function updateSize() {
    const wide = preference === 'wide' || (browsing && preference !== 'compact');
    root.toggleAttribute('data-place-wide', !narrow.matches && wide);
    paintWidth(narrow.matches ? navigatorUi.level === 2 : wide);
  }
  navigatorUi.onChange(updateSize); narrow.addEventListener('change', updateSize);
  width.onclick = () => {
    if (narrow.matches) { navigatorUi.setLevel(navigatorUi.level === 2 ? 1 : 2); updateSize(); return; }
    preference = root.hasAttribute('data-place-wide') ? 'compact' : 'wide';
    try { localStorage.setItem('chicago4d.places.navigator.width', preference); } catch {}
    navigatorUi.open(); updateSize();
  };
  function select(mode) {
    for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.placeMode === mode));
    credit.hidden = mode !== 'original';
    if (mode !== 'restored') browsing = false;
    updateSize();
  }
  select('original'); updateSize();
  return { select, library() { browsing = true; updateSize(); } };
}
