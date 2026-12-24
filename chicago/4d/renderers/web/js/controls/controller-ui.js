import { BUTTON, BUTTON_ACTIONS, LAYOUTS, controller, controlRows } from './controller-profile.js';

function element(doc, tag, text) {
  const el = doc.createElement(tag);
  if (text != null) el.textContent = text;
  return el;
}
function select(doc, values) {
  const el = element(doc, 'select');
  for (const [value, title] of values) {
    const option = element(doc, 'option', title); option.value = value; el.append(option);
  }
  return el;
}
function row(host, title, control) {
  const label = element(host.ownerDocument, 'label');
  label.className = 'pad-setting'; label.append(element(host.ownerDocument, 'span', title), control); host.append(label);
}
export function mountControllerSetup(host, p = controller) {
  if (!host) return;
  const doc = host.ownerDocument;
  const status = element(doc, 'p'); status.className = 'pad-status'; status.setAttribute('role', 'status');
  host.append(status);
  const layout = select(doc, Object.entries(LAYOUTS)); row(host, 'Button labels', layout);
  layout.onchange = () => p.set('layout', layout.value);
  const boxes = new Map();
  for (const [key, title] of [['help', 'Show controller on screen'], ['leftHanded', 'Swap movement and look sticks'], ['invertY', 'Invert vertical look']]) {
    const checkbox = element(doc, 'input'); checkbox.type = 'checkbox'; row(host, title, checkbox);
    checkbox.onchange = () => p.set(key, checkbox.checked); boxes.set(key, checkbox);
  }
  const remap = element(doc, 'details'); remap.className = 'pad-remap';
  remap.append(element(doc, 'summary', 'Button assignments')); host.append(remap);
  const cameraActions = {
    [BUTTON.RIGHT]: 'Camera mode', [BUTTON.LEFT]: 'Recenter camera',
    [BUTTON.LB]: 'Camera closer', [BUTTON.RB]: 'Camera farther', [BUTTON.LT]: 'Focus',
  };
  const action = select(doc, BUTTON_ACTIONS.map((title, i) =>
    [i, p.cameraAvailable && cameraActions[i] ? cameraActions[i] + ' / ' + title : title]));
  row(remap, 'Action', action);
  const assign = element(doc, 'button'), reset = element(doc, 'button', 'Reset buttons');
  assign.type = reset.type = 'button';
  assign.onclick = () => p.capture === null ? p.listenFor(Number(action.value)) : p.cancel();
  reset.onclick = () => p.reset();
  remap.append(assign, reset);
  remap.addEventListener('toggle', () => { if (!remap.open) p.cancel(); });
  const paint = () => {
    status.textContent = p.capture !== null ? 'Press the physical button to assign it.' : p.device ?
      'Connected · ' + (p.layout === 'generic' ? p.device.id : LAYOUTS[p.layout]) + ' · ' + p.label(11) + ' or K shows controls' : 'Pair a controller with your device, then press any button.';
    layout.value = p.prefs.layout;
    for (const [key, box] of boxes) box.checked = p.prefs[key];
    assign.disabled = reset.disabled = !p.device; action.disabled = p.capture !== null;
    assign.textContent = p.capture !== null ? 'Cancel assignment' : 'Change ' + p.label(Number(action.value));
  };
  action.onchange = paint; paint(); return p.listen(paint);
}

// Positions refer to the physical pad, independent of the action assigned to a button.
function diagram(doc, p) {
  const shape = element(doc, 'div'); shape.className = 'pad-diagram'; shape.setAttribute('aria-hidden', 'true');
  shape.innerHTML = '<svg viewBox="0 0 180 78" fill="none" aria-hidden="true"><path d="M34 10Q45 4 59 10L72 14H108L121 10Q139 3 148 14Q156 23 166 62Q170 76 157 74Q150 73 132 55H48Q32 72 24 74Q11 76 14 62L24 23Q26 14 34 10Z" fill="currentColor" fill-opacity=".09" stroke="currentColor" stroke-width="2"/><path d="M43 23V39M35 31H51" stroke="currentColor" stroke-width="5" stroke-linecap="round"/><circle cx="65" cy="48" r="8" stroke="currentColor"/><circle cx="112" cy="48" r="8" stroke="currentColor"/></svg>';
  const pts = [[0, 143, 43], [1, 154, 32], [2, 132, 32], [3, 143, 21]];
  for (const [index, x, y] of pts) {
    const logical = p.binding.indexOf(index);
    const glyph = element(doc, 'b', logical < 0 ? '·' : p.label(logical));
    glyph.style.left = (x / 180 * 100) + '%'; glyph.style.top = (y / 78 * 100) + '%'; shape.append(glyph);
  }
  return shape;
}
/**
 * The teen playtest (2026-12-05): at phone size the on-screen controller panel covered a
 * good part of the town, with no controller in hand. On a touch screen or a phone-width
 * window it stays off until a controller is actually connected; Settings' "Show controller
 * on screen" still decides once one is. A laptop's or desktop's own window is unchanged.
 */
export const PHONE_PAD_QUERY = '(pointer: coarse), (max-width: 620px)';
export function controllerHelpShown(p, small = false) {
  return !!p?.prefs?.help && (!small || !!p.device);
}
export function mountControllerHud(doc, p = controller) {
  const host = doc.getElementById('controller-help');
  const prompts = [...doc.querySelectorAll('[data-pad-prompt]')];
  const smallQuery = doc.defaultView?.matchMedia?.(PHONE_PAD_QUERY) ?? null;
  function paint() {
    for (const el of prompts) {
      el.hidden = !p.device; el.textContent = p.label(Number(el.dataset.padPrompt));
    }
    if (!host) return;
    host.hidden = !controllerHelpShown(p, !!smallQuery?.matches);
    if (host.hidden) return;
    const rows = controlRows(p, p.menu);
    const legend = element(doc, 'dl');
    for (const [key, , title] of rows) legend.append(element(doc, 'dt', key), element(doc, 'dd', title));
    const head = element(doc, 'div'); head.className = 'pad-help-head';
    head.append(diagram(doc, p), element(doc, 'strong', p.menu ? 'Menu controls' : 'Walk controls'));
    host.replaceChildren(head, legend);
  }
  smallQuery?.addEventListener?.('change', paint);
  paint(); return p.listen(paint);
}
