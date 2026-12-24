/**
 * T-3939 — the instrument's ring. The owner, 2026-11-30: the round keys under the map were
 * "starting to get messy"; the heading pill goes to the bottom of the map circle, and every key
 * takes a slot "on the ring around connected to the map circle", so a key that has to show
 * (Window, Report a bug) is one more slot and the ring grows. Mute goes up there too. "Make it
 * slick and pick up the theme", and "that ring should be fully customizable by the user" in
 * Settings, which keeps the ring's choices in one place (Settings › Display › Map ring).
 *
 * The keys keep their own elements and their own jobs: the fly key, the street switch, Window,
 * Recenter, VR and Report a bug are where their modules made them, and the ring only places
 * them. The ring makes the keys that had no home here: Sound (mute all), Music, and shortcuts
 * to the Navigator's apps. A key's own module still decides whether it CAN show (Window only on
 * a touch screen, Recenter only while the window is open); the visitor decides whether it
 * SHOULD, and in what order.
 *
 * Geometry: slots hug the face, from just left of the heading pill up the face's left side,
 * one key and a gap apart; a key that would leave the screen starts the next orbit, a ring
 * further out. Each orbit's track is drawn by css/walk.css from the custom properties `layout`
 * writes on #hud-instrument (no element of its own: the slots are what take the room).
 */
import { t } from './strings/index.js';
import { cameraName, nextCameraMode } from './strings/ring.js';
import { BUG_ICON } from './bug-report.js';

const svg = (d, w = 15) => `<svg viewBox="0 0 24 24" width="${w}" height="${w}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const SPEAKER = '<path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z"/>';
/** The keys the ring makes for itself, by id: an icon and what a press does (`act` in mountRing). */
const MADE = {
  camera: { icon: svg('<path d="M3 7h4l2-3h6l2 3h4q1 0 1 1v11q0 1-1 1H3q-1 0-1-1V8q0-1 1-1Z"/><circle cx="12" cy="13" r="4"/>') },
  sound: { icon: svg(`${SPEAKER}<path class="ring-on" d="M15.5 9c1.4 1.6 1.4 4.4 0 6m2.6-8.5c2.8 3 2.8 8 0 11"/><path class="ring-off" d="M16 9.5l5 5m0-5l-5 5"/>`), toggle: true },
  music: { icon: svg('<path d="M9 17.5V6l10-2v11.5"/><circle cx="6.5" cy="17.5" r="2.5"/><circle cx="16.5" cy="15.5" r="2.5"/><path class="ring-off" d="M4 4l16 16"/>'), toggle: true },
  jaunts: { icon: svg('<path d="M4 19c3-1 4-5 8-5s5 3 8 2"/><circle cx="6" cy="7" r="2"/><path d="M14 5h6v5"/><path d="M20 5l-6 6"/>'), app: 'jaunts' },
  people: { icon: svg('<circle cx="9" cy="8" r="3"/><path d="M3.5 19c.7-3.4 2.8-5 5.5-5s4.8 1.6 5.5 5"/><circle cx="17" cy="9" r="2.3"/><path d="M15.5 14.3c2.6-.4 4.4 1 5 4.2"/>'), app: 'people' },
  jump: { icon: svg('<circle cx="12" cy="12" r="8"/><path d="M12 7.5V12l3 2"/><path d="M4 12H2.5M21.5 12H20"/>'), app: 'jump' },
  guide: { icon: svg('<circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.4a2.5 2.5 0 1 1 3.3 2.4c-.6.3-.9.8-.9 1.5v.4"/><path d="M12 16.8v.2"/>'), app: 'guide' },
  settings: { icon: svg('<circle cx="12" cy="12" r="3"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8"/>'), app: 'settings' },
  // T-4118 (Kevin, 2026-12-09: "a button ... that you can add to the round menu bar to toggle
  // expert mode on/off"): a scholar's cap, lit while Expert mode is on.
  expert: { icon: svg('<path d="M2.5 9.5 12 5l9.5 4.5L12 14z"/><path d="M6.5 11.6v3.9c1.5 1.5 3.3 2.2 5.5 2.2s4-.7 5.5-2.2v-3.9"/><path d="M21.5 9.5v5"/>'), toggle: true },
};

/**
 * Every key the ring can hold, in the order a new visitor gets: `el` is the id of a key some
 * other module makes; `made` is one the ring makes; `on` is whether it is in the ring by
 * default; `when` says the key shows only where its module offers it; `setting` is a key
 * whose on/off is an older setting of its own (Report a bug's `bugKey`, T-3743).
 */
export const RING_KEYS = Object.freeze([
  // T-4118: flying waits for Expert mode (hud.js § flyByHand); the key shows off Expert only
  // while you are aloft, so a ride that flew you has its key to land.
  { id: 'fly', el: 'btn-fly', on: true, when: 'expert' },
  { id: 'streets', el: 'street-toggle', on: true, when: 'expert' },
  { id: 'sound', made: true, on: true },
  { id: 'expert', made: true, on: true },
  { id: 'camera', made: true, on: true },
  { id: 'window', el: 'btn-window', on: true, when: 'touch' },
  { id: 'recenter', el: 'btn-window-recenter', on: true, when: 'window' },
  { id: 'vr', el: 'btn-vr', on: true, when: 'headset' },
  { id: 'bug', el: 'bug-key', on: true, setting: 'bugKey' },
  { id: 'music', made: true, on: false },
  { id: 'jaunts', made: true, on: false },
  { id: 'people', made: true, on: false },
  { id: 'jump', made: true, on: false },
  { id: 'guide', made: true, on: false },
  { id: 'settings', made: true, on: false },
].map(Object.freeze));
const BY_ID = new Map(RING_KEYS.map((k) => [k.id, k]));
/**
 * The owner, 2026-11-30: "If things are highly context sensitive like window mode, you can
 * indicate ... how it does not show or shows inactive". A key that shows only where its module
 * offers it can, by the visitor's choice, keep its slot when it cannot be used, drawn dimmed and
 * taking no press (`~id` in the stored list). Street names wait for Expert mode, which is a
 * choice and not a context, so it only hides.
 */
const DIMMABLE = new Set(['touch', 'window', 'headset']);
export const dimmable = (id) => DIMMABLE.has(BY_ID.get(id)?.when);

/**
 * The ring as the visitor arranged it: every key once, in their order, each on or off. The
 * stored form (`settings.ring`) is a list of ids, an id written `-id` when it is off; a key
 * the list does not name (one added since it was stored) takes its default place and state.
 * `bugKey` is Report a bug's own switch and wins over the list for that key.
 */
export function ringList(stored, { bugKey, cameraAvailable = false } = {}) {
  const seen = new Set();
  const out = [];
  for (const raw of Array.isArray(stored) ? stored : []) {
    const off = typeof raw === 'string' && raw.startsWith('-');
    const dim = typeof raw === 'string' && raw.startsWith('~');
    const id = typeof raw === 'string' ? raw.replace(/^[-~]/, '') : '';
    if (!BY_ID.has(id) || seen.has(id)) continue;
    seen.add(id);
    out.push({ id, on: !off, dim: dim && DIMMABLE.has(BY_ID.get(id).when) });
  }
  RING_KEYS.forEach((k, i) => {
    if (seen.has(k.id)) return;
    // A key new to a stored list goes where it stands by default: after the keys that precede it.
    const before = RING_KEYS.slice(0, i).map((p) => p.id);
    let at = 0;
    out.forEach((x, j) => { if (before.includes(x.id)) at = j + 1; });
    out.splice(at, 0, { id: k.id, on: k.on, dim: false });
  });
  if (bugKey !== undefined) out.find((x) => x.id === 'bug').on = bugKey !== false;
  // The loaded scene and site decide availability. A saved order from a
  // different visit cannot install the shortcut or its settings row.
  return cameraAvailable ? out : out.filter(x => x.id !== 'camera');
}

/** The stored form of a list from ringList. */
export function ringValue(list) {
  return list.map((x) => (!x.on ? `-${x.id}` : x.dim ? `~${x.id}` : x.id));
}

/** Move the key `id` one place up (-1) or down (+1); returns a new list. */
export function moveKey(list, id, step) {
  const i = list.findIndex((x) => x.id === id);
  const j = i + Math.sign(step);
  if (i < 0 || j < 0 || j >= list.length) return list;
  const next = list.slice();
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}

const rad = (deg) => (deg * Math.PI) / 180;
/** A slot's centre, from the face's centre: angle 0 is up, and it turns clockwise (as a compass). */
export function slotAt(angle, r) {
  return { x: r * Math.sin(rad(angle)), y: -r * Math.cos(rad(angle)) };
}

/**
 * Where `n` keys go. `face` is the face's diameter, `key` a key's, `gap` the room between a key
 * and its neighbours and the face. `fits(x, y, orbit)` says whether a key centred at (x, y) from
 * the face's centre is clear (of the pill, of the screen's edges); the first orbit starts at the
 * first angle from `from` it clears, and a key that cannot fit starts the next orbit, a key and a
 * gap further out. Returns `{ slots: [{ angle, r, orbit, x, y }], orbits: [{ r, from, to }] }`.
 */
export function plan(n, { face, key, gap, from = 200, to = 352, fits = () => true, maxOrbits = 3 } = {}) {
  const slots = [];
  const orbits = [];
  for (let o = 0; o < maxOrbits && slots.length < n; o++) {
    const r = face / 2 + gap + key / 2 + o * (key + gap);
    const step = (2 * Math.asin(Math.min(1, (key + gap) / (2 * r))) * 180) / Math.PI;
    let a = from;
    while (a <= to && !fits(slotAt(a, r).x, slotAt(a, r).y, o)) a += 1;
    const first = slots.length;
    while (a <= to && slots.length < n) {
      const p = slotAt(a, r);
      if (!fits(p.x, p.y, o)) break;
      slots.push({ angle: Math.round(a * 10) / 10, r, orbit: o, x: p.x, y: p.y });
      a += step;
    }
    if (slots.length > first) orbits.push({ r, from: slots[first].angle, to: slots.at(-1).angle });
  }
  return { slots, orbits };
}

/**
 * Mount the ring on #hud-instrument. `act(id)` runs a made key's press (main.js knows the
 * sound and the Navigator); `stored` is `settings.ring`; `bugKey` is Report a bug's switch.
 * Returns `{ apply(stored, bugKey), layout(), paint({ sound, music, expert, camera }), list, keys }`.
 */
export function mountRing({ doc = globalThis.document, stored = null, bugKey = true, cameraAvailable = false, act = () => {} } = {}) {
  const inst = doc?.getElementById?.('hud-instrument');
  const face = doc?.getElementById?.('overview-map');
  const pill = doc?.getElementById?.('compass');
  const shelf = inst?.querySelector?.('.instrument-keys');
  if (!inst || !face || !shelf) return null;
  const win = doc.defaultView ?? globalThis;
  let list = ringList(stored, { bugKey, cameraAvailable });
  const made = new Map();
  for (const [id, m] of Object.entries(MADE)) {
    if (id === 'camera' && !cameraAvailable) continue;
    const b = doc.createElement('button');
    b.type = 'button';
    b.id = `ring-${id}`;
    b.className = 'ring-key';
    b.dataset.ring = id;
    b.innerHTML = m.icon;
    const label = t(`ring.key.${id}`);
    b.title = label;
    b.setAttribute('aria-label', label);
    if (id === 'camera') b.setAttribute('aria-keyshortcuts', 'J');
    if (m.toggle) b.setAttribute('aria-pressed', 'false');
    b.addEventListener('pointerdown', (e) => e.stopPropagation());
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      // Return the movement keys and sticks to the walk after a tap or
      // controller press. Tab users keep focus for the next Enter.
      if (id === 'camera' && (e.detail || doc.documentElement.dataset.input === 'gamepad')) b.blur();
      act(id, m.app ?? null);
    });
    shelf.append(b);
    made.set(id, b);
  }
  function paintCamera(mode) {
    const key = made.get('camera');
    if (!key || key.dataset.cameraMode === mode) return;
    const label = t('ring.camera.label', { current: cameraName(mode), next: cameraName(nextCameraMode(mode)) });
    key.dataset.cameraMode = mode;
    key.title = label;
    key.setAttribute('aria-label', label);
  }
  paintCamera('first');
  const elOf = (id) => made.get(id) ?? doc.getElementById(BY_ID.get(id)?.el ?? '');

  /** Whether a key takes a slot now: in the ring, made, and not hidden by its own module. */
  function showing(el) {
    if (!el || el.hasAttribute('data-ring-off')) return false;
    if (el.hasAttribute('data-ring-idle')) return true;
    if (el.hidden) return false;
    return win.getComputedStyle?.(el).display !== 'none';
  }

  let frame = 0;
  function layout() {
    frame = 0;
    // Each key in the ring in the visitor's order; the rest are put away.
    for (const x of list) {
      const el = elOf(x.id);
      if (!el) continue;
      el.toggleAttribute('data-ring-off', !x.on && x.id !== 'bug');
      el.style.order = String(list.indexOf(x));
      // Dimmed while its module has it hidden: in its slot, taking no press or focus.
      if (!el.dataset.ringTitle && el.title && !el.hasAttribute('data-ring-idle')) el.dataset.ringTitle = el.title;
      const idle = x.on && x.dim && el.hidden;
      if (idle !== el.hasAttribute('data-ring-idle')) {
        el.toggleAttribute('data-ring-idle', idle);
        el.toggleAttribute('inert', idle);
        if (idle) el.title = t('ring.idle', { key: t(`ring.key.${x.id}`), when: t(`ring.when.${BY_ID.get(x.id).when}`) });
        else if (!made.has(x.id)) el.title = el.dataset.ringTitle ?? el.title;
      }
    }
    const ringed = showing(face);
    inst.classList.toggle('is-ringed', ringed);
    const keys = list.filter((x) => x.on).map((x) => elOf(x.id)).filter(showing);
    if (!ringed) {
      for (const el of keys) { el.style.left = ''; el.style.top = ''; }
      inst.removeAttribute('data-orbits');
      return;
    }
    const fw = face.offsetWidth;
    // Not drawn yet (the arrival is up, a card holds the screen): placed when the face has a size.
    if (!fw || !inst.getClientRects().length) return;
    const cx = face.offsetLeft + fw / 2;
    const cy = face.offsetTop + face.offsetHeight / 2;
    const k = keys[0]?.offsetWidth || 28;
    const phone = win.matchMedia?.('(max-width: 520px)')?.matches;
    const gap = phone ? 3 : 4;
    const box = inst.getBoundingClientRect();
    const p = pill && showing(pill) ? {
      l: pill.offsetLeft - cx, r: pill.offsetLeft + pill.offsetWidth - cx,
      t: pill.offsetTop + (pill.offsetParent === inst ? 0 : pill.offsetParent?.offsetTop ?? 0) - cy,
    } : null;
    if (p) p.b = p.t + pill.offsetHeight;
    const half = k / 2 + gap;
    const top = (box.top + cy) - (parseFloat(win.getComputedStyle?.(doc.documentElement).getPropertyValue('--safe-t')) || 0);
    // What else stands in the row: the year chip, the EXPERT label. A slot keeps clear of them.
    const others = [...(inst.parentElement?.children ?? [])].filter((el) => el !== inst && showing(el))
      .map((el) => el.getBoundingClientRect()).filter((r) => r.width && r.height)
      .map((r) => ({ l: r.left - box.left - cx, r: r.right - box.left - cx, t: r.top - box.top - cy, b: r.bottom - box.top - cy }));
    const fits = (x, y) => {
      if (p && x + half > p.l && x - half < p.r && y + half > p.t && y - half < p.b) return false;
      // Nothing below the pill: the street readout hangs there.
      if (p && y + k / 2 > p.b) return false;
      if (others.some((o) => x + half > o.l && x - half < o.r && y + half > o.t && y - half < o.b)) return false;
      if (y - k / 2 < 4 - top) return false; // off the top of the screen
      if (box.left + cx + x - k / 2 < 4) return false;
      return true;
    };
    // Two orbits at most, each with its track; a key past them waits for a slot (Settings says so).
    const { slots, orbits } = plan(keys.length, { face: fw, key: k, gap, fits, maxOrbits: 2 });
    keys.forEach((el, i) => {
      const s = slots[i];
      el.toggleAttribute('data-ring-spare', !s);
      el.style.left = s ? `${Math.round(cx + s.x - k / 2)}px` : '';
      el.style.top = s ? `${Math.round(cy + s.y - k / 2)}px` : '';
    });
    inst.style.setProperty('--ring-cx', `${cx}px`);
    inst.style.setProperty('--ring-cy', `${cy}px`);
    inst.style.setProperty('--ring-bw', `${k + gap * 2}px`);
    orbits.slice(0, 2).forEach((o, i) => {
      const n = i + 1;
      inst.style.setProperty(`--o${n}-r`, `${o.r}px`);
      inst.style.setProperty(`--o${n}-a`, `${o.from}deg`);
      inst.style.setProperty(`--o${n}-span`, `${o.to - o.from}deg`);
      const a = slotAt(o.from, o.r), b = slotAt(o.to, o.r), c = o.r + (k + gap * 2) / 2;
      inst.style.setProperty(`--o${n}-ax`, `${c + a.x}px`);
      inst.style.setProperty(`--o${n}-ay`, `${c + a.y}px`);
      inst.style.setProperty(`--o${n}-bx`, `${c + b.x}px`);
      inst.style.setProperty(`--o${n}-by`, `${c + b.y}px`);
    });
    inst.dataset.orbits = String(Math.min(2, orbits.length));
  }
  const soon = () => {
    if (!frame) frame = win.requestAnimationFrame ? win.requestAnimationFrame(layout) : setTimeout(layout, 16);
  };

  // A key's own module shows or hides it (Window, Recenter, VR, Report a bug made late), the
  // face goes with the map's switch, Expert mode shows the street switch: lay out again. Only
  // `hidden` and the keys' shelf are watched, never text: the heading and the street readout
  // rewrite their words as you walk, and the ring must not be laid out every frame for it.
  const watch = new (win.MutationObserver ?? globalThis.MutationObserver)(soon);
  const row = inst.querySelector('.compass-row');
  // The fly key's `aria-pressed` too: off Expert it shows only while you are aloft (T-4118).
  watch.observe(row ?? inst, { subtree: true, attributes: true, attributeFilter: ['hidden', 'aria-pressed'] });
  watch.observe(shelf, { childList: true });
  watch.observe(face, { attributes: true, attributeFilter: ['hidden'] });
  watch.observe(doc.documentElement, { attributes: true, attributeFilter: ['data-researcher-mode', 'data-text-scale', 'data-skin'] });
  win.addEventListener?.('resize', soon);
  // The HUD shown after the arrival, the face resized by a phone's turn: the face's box changes.
  const RO = win.ResizeObserver ?? globalThis.ResizeObserver;
  if (RO) new RO(soon).observe(face);
  doc.fonts?.ready?.then?.(soon);
  layout();

  return {
    /** A new arrangement from Settings › Display › Map ring. */
    apply(next, bug = bugKey) { bugKey = bug; list = ringList(next, { bugKey, cameraAvailable }); layout(); return list; },
    layout,
    /** Light the Sound and Music keys while each plays (main.js § paintSoundToggle), and the
     *  Expert key while Expert mode is on (T-4118; main.js passes `expert` alone on a change). */
    paint({ sound, music, expert, camera } = {}) {
      if (camera !== undefined) paintCamera(camera);
      const set = (el, on, word) => {
        if (!el) return;
        // The Expert key says which way it stands: "Expert mode: on" or "…: off" (T-4118).
        const label = t(`ring.key.${word}${on ? (word === 'expert' ? '.on' : '') : '.off'}`);
        // Written only on a change: a change of `aria-pressed` re-lays the ring.
        if (el.getAttribute('aria-pressed') !== String(!!on)) el.setAttribute('aria-pressed', String(!!on));
        el.title = label;
        el.setAttribute('aria-label', label);
      };
      if (sound !== undefined) set(made.get('sound'), sound, 'sound');
      if (music !== undefined) set(made.get('music'), music, 'music');
      if (expert !== undefined) set(made.get('expert'), expert, 'expert');
    },
    get list() { return list; },
    keys: made,
  };
}

/**
 * Settings › Display › Map ring: every key, a switch and a place, and for a key that only shows in
 * some places, whether it hides or dims there. Built here (index.html is at the year doors' copy
 * floor). Each row is made once and moved, so a key keeps its focus as it moves. `change(list,
 * id)` is called with the new list on every edit; Report a bug's switch keeps its id,
 * `s-bug-key`, and hud.js keeps its own `bugKey` setting in step with it.
 */
export function ringSettings({ doc = globalThis.document, after, list, change = () => {} } = {}) {
  if (!after || doc.getElementById('s-ring')) return null;
  const group = doc.createElement('div');
  group.className = 'settings-group ring-settings';
  group.id = 's-ring';
  group.dataset.setPane = after.dataset?.setPane || 'display';
  group.hidden = !!after.hidden;
  const h = doc.createElement('h4');
  h.textContent = t('ring.settings.title');
  const note = doc.createElement('p');
  note.className = 'legend-note';
  note.textContent = t('ring.settings.note');
  const ol = doc.createElement('ol');
  ol.className = 'ring-list';
  group.append(h, note, ol);
  after.after(group);
  let now = list;
  const rows = new Map();
  const edit = (id, patch) => { now = now.map((y) => (y.id === id ? { ...y, ...patch } : y)); change(now, id); };

  function arrow(dir, id) {
    const b = doc.createElement('button');
    b.type = 'button';
    b.className = 'ring-move';
    b.dataset.move = dir;
    const word = t(`ring.settings.${dir}`, { key: t(`ring.key.${id}`) });
    b.setAttribute('aria-label', word);
    b.title = word;
    b.innerHTML = svg(dir === 'up' ? '<path d="M6 14l6-6 6 6"/>' : '<path d="M6 10l6 6 6-6"/>', 14);
    b.addEventListener('click', () => {
      now = moveKey(now, id, dir === 'up' ? -1 : 1);
      order();
      if (b.disabled) rows.get(id)?.querySelector('input')?.focus?.({ preventScroll: true });
      change(now, id);
    });
    return b;
  }
  function row(x) {
    const key = BY_ID.get(x.id);
    const li = doc.createElement('li');
    li.className = 'ring-row';
    li.dataset.ring = x.id;
    const label = doc.createElement('label');
    label.className = 'check-field';
    const box = doc.createElement('input');
    box.type = 'checkbox';
    box.id = x.id === 'bug' ? 's-bug-key' : `s-ring-${x.id}`;
    box.checked = x.on;
    box.dataset.ring = x.id;
    const icon = doc.createElement('span');
    icon.className = 'ring-row-icon';
    icon.setAttribute('aria-hidden', 'true');
    // Report a bug's key is made after Settings, so its icon is read from its module.
    const drawn = MADE[x.id]?.icon ?? (x.id === 'bug' ? BUG_ICON : doc.getElementById(key.el)?.querySelector('svg')?.outerHTML);
    if (drawn) icon.innerHTML = drawn; else icon.textContent = x.id === 'vr' ? 'VR' : '';
    const words = doc.createElement('span');
    words.className = 'ring-row-words';
    const name = doc.createElement('span');
    name.className = 'ring-row-name';
    name.textContent = t(`ring.key.${x.id}`);
    words.append(name);
    if (key.when) {
      const when = doc.createElement('small');
      when.textContent = t(`ring.when.${key.when}`);
      words.append(when);
    }
    label.append(icon, words, box);
    li.append(label, arrow('up', x.id), arrow('down', x.id));
    let sel = null;
    if (dimmable(x.id)) {
      // Where the key cannot be used: hidden, or kept in its slot, dimmed.
      sel = doc.createElement('select');
      sel.id = `s-ring-${x.id}-idle`;
      sel.className = 'ring-idle';
      sel.setAttribute('aria-label', t('ring.settings.idle', { key: t(`ring.key.${x.id}`) }));
      for (const v of ['hide', 'dim']) {
        const o = doc.createElement('option');
        o.value = v;
        o.textContent = t(`ring.settings.idle.${v}`);
        sel.append(o);
      }
      sel.value = x.dim ? 'dim' : 'hide';
      sel.disabled = !x.on;
      sel.addEventListener('change', () => edit(x.id, { dim: sel.value === 'dim' }));
      li.append(sel);
    }
    box.addEventListener('change', () => {
      if (sel) sel.disabled = !box.checked;
      edit(x.id, { on: box.checked });
    });
    rows.set(x.id, li);
    return li;
  }
  function order() {
    now.forEach((x, i) => {
      const li = rows.get(x.id) ?? row(x);
      if (ol.children[i] !== li) ol.insertBefore(li, ol.children[i] ?? null);
      li.querySelector('[data-move="up"]').disabled = i === 0;
      li.querySelector('[data-move="down"]').disabled = i === now.length - 1;
    });
  }
  order();
  return {
    group,
    /** Paint another arrangement (Report a bug switched elsewhere, a reset). */
    paint(next) {
      now = next;
      for (const x of now) {
        const li = rows.get(x.id);
        const box = li?.querySelector('input');
        if (box) box.checked = x.on;
        const sel = li?.querySelector('select');
        if (sel) { sel.value = x.dim ? 'dim' : 'hide'; sel.disabled = !x.on; }
      }
      order();
    },
    get list() { return now; },
  };
}
