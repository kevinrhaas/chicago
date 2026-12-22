// Physical positions follow the browser's Standard Gamepad layout. Assignments map
// actions to physical inputs, so guides and gameplay always look up the same binding.
export const BUTTON = Object.freeze({
  A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7,
  VIEW: 8, MENU: 9, L3: 10, R3: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15,
});
export const LAYOUTS = {
  auto: 'Automatic', ps4: 'PlayStation 4', ps5: 'PlayStation 5',
  xbox: 'Xbox', switch: 'Switch Pro', generic: 'Numbered buttons',
};
const LABELS = {
  ps4: ['✕', '○', '□', '△', 'L1', 'R1', 'L2', 'R2', 'Share', 'Options', 'L3', 'R3'],
  ps5: ['✕', '○', '□', '△', 'L1', 'R1', 'L2', 'R2', 'Create', 'Options', 'L3', 'R3'],
  xbox: ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'LS', 'RS'],
  switch: ['B', 'A', 'Y', 'X', 'L', 'R', 'ZL', 'ZR', '−', '+', 'LS', 'RS'],
};
const DIRECTIONS = ['↑', '↓', '←', '→'];
export const BUTTON_ACTIONS = ['Inspect / Select', 'Back', 'Interact / Nearby', 'Fly / Walk', 'Previous stop or tab',
  'Next stop or tab', 'Descend', 'Run / Climb', 'Map', 'Navigator', 'Run while moving', 'Show controls',
  'Quick controls / Menu up', 'Go to / Menu down', 'Previous stop / Menu left', 'Next stop / Menu right'];
export function detectLayout(pad) {
  const id = pad?.id ?? '';
  if (/dualsense|playstation\s*5|0ce6|0df2/i.test(id)) return 'ps5';
  if (/dualshock|playstation|sony|054c/i.test(id) || /^wireless controller$/i.test(id.trim())) return 'ps4';
  if (/nintendo|switch|057e/i.test(id)) return 'switch';
  if (/xbox|xinput|x-box|045e/i.test(id)) return 'xbox';
  return 'generic';
}
const STORAGE = 'chicago4d.controller.v1';
const standard = Object.values(BUTTON);
export function createControllerProfile(storage) {
  let saved = {};
  try { saved = JSON.parse(storage?.getItem(STORAGE) || '{}') || {}; } catch { /* use defaults */ }
  let device = null, menu = false, capture = null, cameraAvailable = false;
  const prefs = { layout: Object.hasOwn(LAYOUTS, saved.layout) ? saved.layout : 'auto', help: saved.help === true,
    leftHanded: saved.leftHanded === true, invertY: saved.invertY === true, devices: Object.assign(Object.create(null), saved.devices) };
  const listeners = new Set();
  const notify = () => { for (const fn of listeners) fn(); };
  const save = () => { try { storage?.setItem(STORAGE, JSON.stringify(prefs)); } catch { /* session still works */ } notify(); };
  let binding = standard;
  function readBinding() {
    const stored = prefs.devices[device?.id];
    // A stored mapping must remain usable even after a browser/device update.
    binding = Array.isArray(stored) && stored.length === standard.length && new Set(stored).size === stored.length &&
      stored.every(i => Number.isInteger(i) && i >= 0 && i < 256) ? stored : standard;
  }
  return {
    get device() { return device; }, get menu() { return menu; }, get prefs() { return prefs; },
    get binding() { return binding; }, get capture() { return capture; },
    get layout() { return prefs.layout === 'auto' ? detectLayout(device) : prefs.layout; },
    observe(pad) {
      if ((pad?.id ?? null) === (device?.id ?? null) && (pad?.index ?? null) === (device?.index ?? null)) return;
      device = pad ? { id: pad.id, index: pad.index, mapping: pad.mapping } : null;
      capture = null; readBinding(); notify();
    },
    // Availability follows the current walkthrough, never the stored device.
    get cameraAvailable() { return cameraAvailable; },
    setCameraAvailable(value) { if (value !== cameraAvailable) { cameraAvailable = value; notify(); } },
    setMenu(value) { if (value !== menu) { menu = value; notify(); } },
    set(key, value) {
      if (key === 'layout' ? !Object.hasOwn(LAYOUTS, value) : !['help', 'leftHanded', 'invertY'].includes(key) || typeof value !== 'boolean') return;
      prefs[key] = value; save();
    },
    listen(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    listenFor(button) { if (device && standard.includes(button)) { capture = button; notify(); } },
    cancel() { if (capture !== null) { capture = null; notify(); } },
    assign(raw) {
      if (capture === null || !device || !Number.isInteger(raw) || raw < 0 || raw >= 256) return;
      const next = binding.slice(), old = next.indexOf(raw);
      if (old >= 0) next[old] = next[capture];
      next[capture] = raw; prefs.devices[device.id] = next; binding = next; capture = null; save();
    },
    reset() { if (device) delete prefs.devices[device.id]; capture = null; readBinding(); save(); },
    label(button) {
      const i = binding[button];
      if (this.layout === 'generic' || (device?.mapping !== 'standard' && prefs.layout === 'auto' && device)) return 'B' + (i + 1);
      return LABELS[this.layout]?.[i] ?? DIRECTIONS[i - 12] ?? ('B' + (i + 1));
    },
  };
}
let storage;
try { storage = globalThis.localStorage; } catch { /* private browsing */ }
export const controller = createControllerProfile(storage);

// Keyboard equivalents accompany the controller's markings in the guide and on the HUD.
export function controlRows(p = controller, menu = false) {
  const b = (i) => p.label(i), move = p.prefs.leftHanded ? 'Right stick' : 'Left stick',
    look = p.prefs.leftHanded ? 'Left stick' : 'Right stick';
  if (menu) return [[move, 'Arrows', 'Choose'], [[12, 13, 14, 15].map(b).join(' '), 'Arrows', 'Choose'],
    [b(0), 'Enter', 'Select'], [b(1), 'Esc', 'Back'], [look, 'PgUp / PgDn', 'Scroll'],
    [[4, 5].map(b).join(' / '), '← / →', 'Change tab'], [b(11), 'K', 'Show controls']];
  return [[move, 'WASD', 'Walk'], [look, 'Mouse', 'Look'], [b(0), 'E', 'Inspect'], [b(2), 'R', 'Nearby'],
    [b(1), 'Esc', 'Back'], [b(3), 'F', 'Fly / Walk'], [b(3), 'V', 'The view, while driving'], [b(7), 'Shift / Space', 'Run / Climb'],
    [b(6), 'Q', 'Descend'], [b(10), 'Shift', 'Run while moving'], [b(9), 'N', 'Navigator'], [b(8), 'M', 'Map'],
    ...(p.cameraAvailable ? [[b(BUTTON.RIGHT), 'J', 'Camera mode'], [b(BUTTON.LEFT), 'U', 'Recenter camera'],
      [[BUTTON.LB, BUTTON.RB].map(b).join(' / '), '[ / ]', 'Camera distance'], [b(BUTTON.LT), 'L', 'Hold to focus']] : []),
    [b(12), 'Tab', 'Quick controls'], [b(13), 'G', 'Go to'], [[4, 14].map(b).join(' / '), '', 'Previous stop'],
    [[5, 15].map(b).join(' / '), '', 'Next stop'], [b(11), 'K', 'Show controls']];
}
