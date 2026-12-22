// SPDX-License-Identifier: GPL-3.0-or-later
// T-4515. Mounted only by the opted-in development camera. Camera preferences
// never activate a visit. Look and walk still come from the existing input backend.
import { ownsKeyboard } from './controls/keyboard.js';
import { BUTTON, controller } from './controls/controller-profile.js';
import { reducedMotion, onMotionChange } from './motion.js';
import { cameraModes as modes, cameraName, nextCameraMode } from './strings/ring.js';

const STORAGE = 'chicago4d.dev.camera.v1';

function preferences() {
  let saved;
  try { saved = JSON.parse(localStorage.getItem(STORAGE) ?? localStorage.getItem('chicago4d.dev.1835.camera.v1')); } catch { /* private browsing */ }
  const valid = n => Number.isFinite(n) && n >= .5 && n <= 2 ? n : 1;
  return {
    mode: modes.includes(saved?.mode) ? saved.mode : 'follow',
    zoom: valid(saved?.zoom), sensitivity: valid(saved?.sensitivity),
    reduced: saved?.reduced === true, cinematic: saved?.cinematic === true,
  };
}

export function createCameraControls({ onDisable, onRetry, onMode, initialMode } = {}) {
  const prefs = preferences();
  if (modes.includes(initialMode)) prefs.mode = initialMode;
  const reduce = () => prefs.reduced || reducedMotion();
  const save = () => {
    try { localStorage.setItem(STORAGE, JSON.stringify(prefs)); } catch { /* valid for this visit */ }
  };
  const bar = document.createElement('section');
  bar.id = 'camera1835';
  bar.setAttribute('aria-label', 'Camera');
  bar.innerHTML = `
    <style>
      #camera1835 {
        position:absolute; top:calc(20px + var(--hud-row,38px) + var(--safe-t,0px)); left:10px;
        z-index:3; pointer-events:auto; color:var(--ink); font-size:14px;
      }
      @media (min-width:621px) {
        body.has-navigator #camera1835 { left:calc(var(--nav-rail-w,58px) + 20px) }
        html[data-navigator=open] body.has-navigator #camera1835 { left:calc(var(--nav-open-w,400px) + 20px) }
      }
      #camera1835 [hidden], #camera1835[hidden] { display:none }
      #camera1835 div { display:flex; gap:4px }
      #camera1835 button, #camera1835 select, #camera1835 fieldset {
        font:inherit; background:var(--panel-solid); color:inherit; border:1px solid var(--edge);
        border-radius:var(--r,8px); min-height:36px; padding:5px 9px; margin:0;
      }
      #camera1835 button { cursor:pointer; touch-action:manipulation; user-select:none }
      #camera1835 [aria-pressed=true], #camera1835 [aria-expanded=true] { color:var(--accent); border-color:currentColor }
      #camera1835 [data-focus] { touch-action:none; -webkit-touch-callout:none }
      #camera1835 [data-visitor] {
        position:absolute; top:calc(100% + 5px); left:0; align-items:center;
        width:max-content; max-width:min(220px,100vw - 32px); box-sizing:border-box;
        background:var(--panel-solid); border:1px solid var(--edge); border-radius:var(--r,8px);
        font-size:13px; line-height:1.35; padding:6px 9px; gap:8px;
      }
      #camera1835 [data-visitor] button { flex-shrink:0; color:var(--accent) }
      #camera1835 fieldset {
        position:absolute; top:calc(100% + 5px); box-sizing:border-box;
        width:min(290px,100vw - 24px); min-width:0; padding:10px;
        max-height:calc(100dvh - 132px - var(--safe-t,0px) - var(--safe-b,0px));
        overflow:auto; overscroll-behavior:contain; box-shadow:var(--shadow);
      }
      #camera1835 label { display:flex; align-items:center; gap:6px; min-height:36px }
      #camera1835 input { accent-color:var(--accent); margin:0 }
      #camera1835 input[type=range] { flex:1; min-width:60px; max-width:145px }
      #camera1835 fieldset div { margin:5px 0 }
      #camera1835 fieldset button { flex:1 }
      #camera1835 small { display:block; margin:7px 0; line-height:1.4; color:var(--ink-dim) }
      @media (pointer:coarse) {
        #camera1835 button, #camera1835 label, #camera1835 select { min-height:44px }
        #camera1835 select { font-size:16px }
      }
    </style>
    <div>
      <button type="button" data-open aria-expanded="false" aria-controls="camera1835-settings"></button>
      <button type="button" data-focus aria-pressed="false" aria-keyshortcuts="L" title="Hold to focus (L)">Focus</button>
    </div>
    <div data-visitor hidden>
      <span role="status" aria-live="polite"></span>
      <button type="button" data-retry hidden>Retry</button>
    </div>
    <fieldset id="camera1835-settings" aria-label="Camera settings" hidden>
      <label>View <select data-mode></select></label>
      <div>
        <button type="button" data-angle="0">Recenter</button>
        <button type="button" data-angle="90">Side</button>
        <button type="button" data-angle="180">Front</button>
      </div>
      <label>Distance <input type="range" min=".5" max="2" step=".1" data-zoom><output></output></label>
      <label>Look speed <input type="range" min=".5" max="2" step=".1" data-sensitivity><output></output></label>
      <label><input type="checkbox" data-orbit> Auto orbit</label>
      <label><input type="checkbox" data-cinematic> Cinematic tours</label>
      <label><input type="checkbox" data-reduced> Reduce camera motion</label>
      <small>J cycles views · U recenters · O orbits · Hold L to focus · [ ] change distance · I / B tilt</small>
      <small data-pad></small>
      <div><button type="button" data-off>Disable camera</button><button type="button" data-done>Done</button></div>
    </fieldset>`;
  const get = name => bar.querySelector('[data-' + name + ']');
  const panel = bar.querySelector('fieldset'), toggle = get('open'), focusButton = get('focus'), select = get('mode');
  for (const id of modes) select.add(new Option(cameraName(id), id));
  (document.getElementById('hud') ?? document.body).append(bar);
  const events = new AbortController();
  const listen = (el, name, fn, opts) => el.addEventListener(name, fn, { ...opts, signal: events.signal });
  let orbit = false, angle = null, suspended = false, disposed = false, focusPointer = null;
  const held = new Set();

  function paint() {
    const reduced = reduce();
    if (reduced) orbit = false;
    select.value = prefs.mode;
    get('zoom').disabled = prefs.mode === 'first';
    toggle.textContent = cameraName(prefs.mode) + ' ▾';
    toggle.setAttribute('aria-label', 'Camera view, ' + cameraName(prefs.mode));
    get('reduced').checked = reduced;
    get('reduced').disabled = reducedMotion();
    get('orbit').disabled = get('cinematic').disabled = reduced;
    get('orbit').checked = orbit;
    get('cinematic').checked = prefs.cinematic && !reduced;
    for (const key of ['zoom', 'sensitivity']) {
      const slider = get(key);
      slider.value = String(prefs[key]);
      slider.nextElementSibling.value = prefs[key].toFixed(1) + '×';
    }
  }
  function padHint() {
    const label = (button, name) => controller.device ? controller.label(button) : name;
    get('pad').textContent = `Controller · Hold ${label(BUTTON.LT, 'left trigger')} to focus. Outside jaunts, press `
      + `${label(BUTTON.RIGHT, 'D-pad right')} to cycle and ${label(BUTTON.LEFT, 'D-pad left')} to recenter. `
      + `${label(BUTTON.LB, 'Left bumper')} and ${label(BUTTON.RB, 'right bumper')} change distance.`;
  }
  padHint();
  const unsubscribePad = controller.listen(padHint);
  const unsubscribe = onMotionChange(paint);
  function stopOrbit() {
    if (orbit) { orbit = false; paint(); }
  }
  function choose(mode, spin = mode === 'orbit') {
    if (!modes.includes(mode)) return;
    prefs.mode = mode;
    onMode?.(mode);
    orbit = spin && !reduce();
    paint();
    save();
  }
  function cycle() { choose(nextCameraMode(prefs.mode)); }
  function frame(deg) {
    angle = deg * Math.PI / 180;
    if (deg !== 0) choose('orbit', false);
    else stopOrbit();
  }
  function distance(step) {
    if (prefs.mode === 'first') return;
    prefs.zoom = Math.min(2, Math.max(.5, Math.round((prefs.zoom + step) * 10) / 10));
    paint();
    save();
  }
  // T-4526. Keep the camera menu available, including a way out of a
  // failed build. A temporary loading state must never become a preference.
  const visitor = get('visitor'), retry = get('retry');
  const notices = { loading: 'Preparing your character…', failed: 'Character unavailable.', hidden: 'People are hidden.',
    ride: 'Ride camera active. Choose another view to return.' };
  let notice = '';
  function visitorStatus(status) {
    const next = notices[status] ?? '';
    if (next === notice) return;
    notice = next;
    visitor.querySelector('[role=status]').textContent = notice;
    if (document.activeElement === retry && status !== 'failed') retry.blur();
    retry.hidden = status !== 'failed';
    visitor.hidden = !notice || !panel.hidden;
  }
  listen(retry, 'click', () => visitorStatus(onRetry?.()));
  function open(show) {
    visitor.hidden = show || !notice;
    panel.hidden = !show;
    toggle.setAttribute('aria-expanded', String(show));
    if (!show && bar.contains(document.activeElement)) document.activeElement.blur();
  }
  listen(toggle, 'click', () => open(panel.hidden));
  listen(get('done'), 'click', () => open(false));
  listen(get('off'), 'click', () => onDisable?.());
  listen(window, 'pointerdown', e => { if (!panel.hidden && !bar.contains(e.target)) open(false); }, { capture: true });
  listen(select, 'change', () => choose(select.value));
  for (const b of bar.querySelectorAll('[data-angle]')) {
    listen(b, 'click', () => { frame(Number(b.dataset.angle)); open(false); });
  }
  for (const key of ['zoom', 'sensitivity', 'reduced', 'cinematic']) {
    const el = get(key);
    listen(el, 'input', () => {
      prefs[key] = el.type === 'checkbox' ? el.checked : el.valueAsNumber;
      paint();
      save();
    });
  }
  listen(get('orbit'), 'change', () => choose('orbit', get('orbit').checked));
  listen(focusButton, 'pointerdown', e => {
    if (e.button !== 0) return;
    e.preventDefault();
    open(false);
    focusPointer = e.pointerId;
    focusButton.setPointerCapture(e.pointerId);
  });
  for (const evt of ['lostpointercapture', 'pointerup', 'pointercancel']) {
    listen(focusButton, evt, e => { if (e.pointerId === focusPointer) focusPointer = null; });
  }
  listen(focusButton, 'contextmenu', e => e.preventDefault());
  listen(focusButton, 'blur', () => { held.delete('Space'); held.delete('Enter'); });
  const actions = { KeyJ: cycle, KeyU: () => frame(0), KeyO: () => choose('orbit', !orbit),
    BracketLeft: () => distance(-.1), BracketRight: () => distance(.1) };
  listen(window, 'keydown', e => {
    if (suspended || e.defaultPrevented || e.isComposing || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.target === focusButton && ['Space', 'Enter'].includes(e.code)) {
      held.add(e.code);
    } else if (e.code === 'Escape' && !panel.hidden && bar.contains(e.target)) {
      open(false);
    } else if (ownsKeyboard(e.target)) return;
    else if (['KeyL', 'KeyI', 'KeyB'].includes(e.code)) held.add(e.code);
    else if (Object.hasOwn(actions, e.code)) {
      if (!e.repeat || e.code.startsWith('Bracket')) actions[e.code]();
    } else return;
    e.preventDefault();
  });
  listen(window, 'keyup', e => held.delete(e.code));
  listen(document, 'focusin', e => {
    if (ownsKeyboard(e.target)) held.clear();
    if (!panel.hidden && !bar.contains(e.target)) open(false);
  });
  listen(document.getElementById('view') ?? bar, 'wheel', e => {
    if (suspended || prefs.mode === 'first' || e.ctrlKey || e.metaKey || !e.deltaY || e.defaultPrevented) return;
    e.preventDefault();
    distance(Math.sign(e.deltaY) / 10);
  }, { passive: false });

  // The backend owns D-pad right even before the camera has loaded. Never
  // consume that edge here too, including on the very first frame.
  let prev = 0, waitForRelease = false;
  function padFocus() {
    const device = controller.device;
    if (!device) { prev = 0; waitForRelease = false; return false; }
    if (controller.menu || controller.capture !== null || document.hidden) { waitForRelease = true; return false; }
    let pad;
    try { pad = navigator.getGamepads?.()[device.index]; } catch { /* permission denied */ }
    if (!pad?.connected || pad.mapping !== 'standard') { prev = 0; return false; }
    const pressed = b => {
      const raw = pad.buttons[controller.binding[b]];
      return typeof raw === 'number' ? raw > .5 : raw?.pressed || raw?.value > .5;
    };
    const now = (pressed(BUTTON.LEFT) ? 1 : 0) | (pressed(BUTTON.LB) ? 2 : 0) | (pressed(BUTTON.RB) ? 4 : 0);
    const down = now & ~prev;
    prev = now;
    // A button used to dismiss a menu shouldn't also change the camera.
    const focus = !!pressed(BUTTON.LT);
    if (suspended || waitForRelease) {
      waitForRelease = !!now || focus;
      return false;
    }
    if (down && !document.querySelector('#jaunt-panel:not([hidden])')) {
      if (down & 1) frame(0);
      if (down & 2) distance(-.1);
      if (down & 4) distance(.1);
    }
    return focus;
  }
  listen(window, 'gamepaddisconnected', () => { prev = 0; waitForRelease = false; });
  function release() {
    held.clear();
    focusPointer = null;
    angle = null;
    stopOrbit();
  }
  listen(window, 'blur', release);
  listen(document, 'visibilitychange', release);
  paint();
  onMode?.(prefs.mode);

  return {
    cycle,
    stopOrbit,
    visitorStatus,
    get wantsVisitor() { return prefs.mode !== 'first'; },
    read(dt, pause = false) {
      const inactive = disposed || !!pause || document.hidden;
      if (inactive !== suspended) {
        suspended = inactive;
        bar.hidden = suspended;
        if (suspended) { release(); open(false); }
      }
      const pad = !disposed && padFocus();
      const focus = !suspended && (pad || focusPointer !== null || held.has('KeyL') || held.has('Space') || held.has('Enter'));
      if (focusButton.getAttribute('aria-pressed') !== String(focus)) focusButton.setAttribute('aria-pressed', String(focus));
      const pitchDelta = (Number(held.has('KeyI')) - Number(held.has('KeyB'))) * Math.min(.1, dt) * 1.6 * prefs.sensitivity;
      if (pitchDelta) stopOrbit();
      const reduced = reduce();
      const result = { ...prefs, reduced, cinematic: prefs.cinematic && !reduced && !suspended, orbit, focus,
        recenter: angle === 0, angle, yawDelta: 0, pitchDelta };
      angle = null;
      return result;
    },
    dispose() {
      disposed = true;
      events.abort();
      unsubscribe();
      unsubscribePad();
      release();
      bar.remove();
    },
  };
}
