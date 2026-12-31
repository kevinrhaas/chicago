/**
 * interact.js — things in the town a visitor can work, and the Interact key (T-3319).
 *
 * The owner, 2026-11-02: *"have like with inspect an interact button ... for the gate
 * where there is only two settings open and closed then you should be able to interact
 * and otherwise for future there may be some kind of interaction sequence on how or a
 * move to do something to interact with objects across the scenes, but start here with
 * the fort gates"*.
 *
 * So an INTERACTABLE is any object with:
 *
 *   id, name, kind          'fort_dearborn_palisade:s', 'South gate', 'gate'
 *   states, state           the states it can be in, and the one it is in now
 *   at, reach               where it is (local ENU [e, n]) and how near a visitor on foot
 *                           must stand to work it (metres)
 *   actions[state]          what can be done from that state: each `{ id, label, to,
 *                           steps }`, landing in state `to` when its last step ends
 *
 * and an action is a SEQUENCE of steps, each `{ label, seconds, run(t), prompt }`: `run`
 * is called with t from 0 to 1 over `seconds` (0 = at once), and a step with a `prompt`
 * waits, before it starts, for the visitor to press Interact again — the key reads the
 * prompt. A gate's open and close are one step each with no prompt; a thing that needs a
 * bar lifted before its leaves swing, or a pump handle worked three times, is the same
 * object with more steps. While a sequence runs the thing carries `running` (`{ action,
 * index, t, waiting }`) and its state is the one it started from; the state changes once,
 * when the last step ends.
 *
 * An action may also carry `refuse()`, asked at each press before it starts: a reason
 * (a string) stops it there and the key says it — a door will not close on someone
 * standing in its swing (T-3442). Null or nothing lets it go.
 *
 * T-3443 (a person who walks home): a step may wait on the world instead of a clock. One
 * with `until()` runs `run(0)` when it starts, is asked `until()` every frame, and ends
 * (with `run(1)`) once it answers true — a figure reaching his door, the door swung open —
 * or after `timeout` seconds (60 when unsaid), so nothing waits forever. An action's
 * `said` is what the key says when it ends (a string, or a function of the thing; '' says
 * nothing); unsaid, it is the thing's name and new state ("South gate open"). A thing with
 * more than one action opens a collapsible Interact list (R), with actions numbered
 * 1, 2, 3 … while open. Escape closes the list. Single actions stay direct.
 *
 * The KEY sits in the quick column (index.html `#btn-interact`; the Inspect key above it was
 * folded into the Nearby menu's Examine rows, Kevin 2026-12-07, E still inspects). It reads
 * Interact and R opens the Nearby list, one thing in reach or many, where a thing with one
 * action is that action ("Mount saddle horse"); a person picked by a click or a tap it names,
 * and opens their own page, until the visitor walks off or looks away. Nothing here knows THREE or the
 * DOM beyond the elements it is handed: tools/test_fort_gates.mjs drives it with fakes.
 */

import { iconSvg } from './menu-icons.js';

export const INTERACT_KEY = 'KeyR';
export const PERSON_GRACE_S = 4;
/** How far past its reach a picked person may be before the pick lets go (metres), never under SELECT_NEAR_M. */
export const SELECT_SLACK_M = 3.5;
export const SELECT_NEAR_M = 6;
/** Looked this far off a picked person (degrees) for this long (seconds), the pick lets go. */
export const SELECT_AWAY_DEG = 75;
export const SELECT_AWAY_S = 1;

/** The same physical action can be offered at a door, a gate, or a stopped carriage. */
export function isDoorAction(thing, action) {
  return !!action && (action.cabDoor === true || ((thing.kind === 'door' || thing.kind === 'gate')
    && (action.id === 'open' || action.id === 'close')));
}

/** One restrained visual language for every year's actions. */
export function actionStyle(action) {
  if (action.id === 'go_inside') return { icon: 'enter', tone: 'return', order: 1 };
  if (action.id === 'go_home') return { icon: 'Neighbors', tone: 'return', order: 2 };
  if (action.id === 'greet') return { icon: 'greet', tone: 'social', order: 0 };
  if (action.id === 'life') return { icon: 'People', tone: 'social', order: 0 };
  if (action.id === 'tale') return { icon: 'story', tone: 'social', order: 0 };
  if (action.id === 'converse') return { icon: 'chat', tone: 'social', order: -1 };
  if (action.id === 'ask') return { icon: 'chat', tone: 'social', order: 0 };
  // Kevin 2026-12-07: the Walk boot (a travel mode's) read as a lab flask here; an errand has a
  // market basket, a courtyard shown its gates swung open, an arch its arch, any other walk footprints
  // (below). By the label: the detail is the day's own words, which may name a garden or a horse.
  if (/errand/i.test(action.label ?? '')) return { icon: 'errand', tone: 'move', order: 0 };
  if (/courtyard|\bcourt\b/i.test(action.label ?? '')) return { icon: 'court-gates', tone: 'move', order: 0 };
  if (/\barch\b/i.test(action.label ?? '')) return { icon: 'arch', tone: 'move', order: 0 };
  if (/\bwalk\b|stroll/i.test(action.label ?? '')) return { icon: 'stroll', tone: 'move', order: 0 };
  const text = `${action.label ?? ''} ${action.detail ?? ''}`;
  if (/chat|talk|discuss|conversation/i.test(text)) return { icon: 'chat', tone: 'social', order: 0 };
  if (/garden|plant|flower/i.test(text)) return { icon: 'garden', tone: 'task', order: 0 };
  if (/food|cook|meal|hearth/i.test(text)) return { icon: 'food', tone: 'task', order: 0 };
  if (/horse|stable/i.test(text)) return { icon: 'horse', tone: 'task', order: 0 };
  if (/walk|round|stroll|visit|show|patrol/i.test(text)) return { icon: 'stroll', tone: 'move', order: 0 };
  return { icon: action.iconName ?? 'chore', tone: 'task', order: 0 };
}

/**
 * @param {object} [o]
 * @param {(thing: object, event: string) => void} [o.onChange]  told on every start, step and finish
 */
export function createInteractions({ onChange = () => {} } = {}) {
  const things = new Map();
  const listeners = new Set([onChange]);
  const tell = (thing, event) => { for (const fn of listeners) fn(thing, event); };

  // T-3553: actions every thing of a kind shares (Tell me a story, after a person's Greet),
  // added to its own: fn(thing, actions) returns the list to offer.
  const extensions = [];
  function actionsOf(thing) {
    let list = thing?.actions?.[thing.state] ?? [];
    for (const fn of extensions) list = fn(thing, list) ?? list;
    return list;
  }

  /** What one press of Interact does at this thing now: { label, action, waiting, busy }. */
  function offer(thing) {
    if (!thing) return null;
    const r = thing.running;
    if (r) {
      const step = r.action.steps[r.index];
      return r.waiting
        ? { label: step.prompt, action: r.action, waiting: true, busy: false }
        : { label: `${step.label ?? r.action.label}…`, action: r.action, waiting: false, busy: true };
    }
    const [action, ...more] = actionsOf(thing);
    return action ? { label: action.label, action, more, waiting: false, busy: false } : null;
  }

  function begin(thing, index) {
    const step = thing.running.action.steps[index];
    thing.running.index = index;
    thing.running.t = 0;
    thing.running.elapsed = 0;
    thing.running.waiting = !!step.prompt;
    if (!step.prompt) step.run?.(0);
    tell(thing, step.prompt ? 'waiting' : 'step');
  }

  function finish(thing) {
    const { action } = thing.running;
    thing.running = null;
    thing.state = action.to ?? thing.state;
    thing.last = action;
    tell(thing, 'done');
  }

  /** Advance one running step by dt seconds; a step done starts the next or finishes. */
  function advance(thing, dt) {
    const r = thing.running;
    if (!r || r.waiting) return;
    const step = r.action.steps[r.index];
    if (typeof step.until === 'function') {
      // T-3443: a step that waits on the world, not the clock.
      r.elapsed += dt;
      if (!step.until(thing) && r.elapsed < (Number(step.timeout) || 60)) return;
      r.t = 1;
      step.run?.(1);
    } else {
      const seconds = Math.max(0, Number(step.seconds) || 0);
      r.t = seconds > 0 ? Math.min(1, r.t + dt / seconds) : 1;
      step.run?.(r.t);
      if (r.t < 1) return;
    }
    if (r.index + 1 < r.action.steps.length) begin(thing, r.index + 1);
    else finish(thing);
  }

  function reachScore(thing, e, n, bearing) {
    if (!thing.at) return Infinity;
    // A thing may be worked from more than one place (`spots`: a door from the foot of its
    // stoop and from every tread up to it); the nearest of them is its distance.
    let [ae, an] = thing.at;
    for (const q of thing.spots ?? []) {
      if (Math.hypot(q[0] - e, q[1] - n) < Math.hypot(ae - e, an - n)) [ae, an] = q;
    }
    const de = ae - e, dn = an - n;
    const d = Math.hypot(de, dn);
    if (d > (thing.reach ?? 5)) return Infinity;
    let s = d;
    if (bearing !== null && d > 0.5) {
      const to = (Math.atan2(de, dn) * 180) / Math.PI;
      const off = Math.abs(((to - bearing + 540) % 360) - 180);
      if (off > 100) s += 3;                      // behind you: only if nothing is ahead
    }
    return s;
  }

  return {
    get list() { return [...things.values()]; },
    get(id) { return things.get(id) ?? null; },
    add(thing) {
      if (!thing?.id || !Array.isArray(thing.states) || !thing.states.includes(thing.state)) {
        throw new Error(`interact: ${thing?.id ?? 'a thing'} needs an id, its states and a state among them`);
      }
      thing.running = null;
      things.set(thing.id, thing);
      return thing;
    },
    remove(id) { return things.delete(id); },
    actionsOf,
    /** T-3553: offer more actions on every thing a rule picks; returns a remover. */
    extend(fn) { extensions.push(fn); return () => { const i = extensions.indexOf(fn); if (i >= 0) extensions.splice(i, 1); }; },
    offer,
    inReach(thing, e, n) {
      return things.get(thing.id) === thing && Number.isFinite(reachScore(thing, e, n, null));
    },
    /**
     * The thing a visitor at (e, n) facing `bearing` (compass degrees) would work: the
     * nearest within its reach, with what is ahead of them preferred to what is behind.
     */
    nearest(e, n, bearing = null) {
      let best = null, score = Infinity;
      for (const thing of things.values()) {
        const s = reachScore(thing, e, n, bearing);
        if (s < score) { score = s; best = thing; }
      }
      return best;
    },
    // The same reach and facing rules as the quick key. Sorted only on request.
    nearby(e, n, bearing = null) {
      return [...things.values()].map(thing => ({ thing, score: reachScore(thing, e, n, bearing) }))
        .filter(item => Number.isFinite(item.score) && offer(item.thing))
        .sort((a, b) => a.score - b.score).map(item => item.thing);
    },
    /**
     * Press Interact on a thing: start its first action, or let a waiting step go.
     * Returns what happened ({ ok, why }); a press while a step is moving does nothing.
     */
    act(id, actionId = null) {
      const thing = typeof id === 'string' ? things.get(id) : id;
      if (!thing) return { ok: false, why: 'nothing there' };
      const r = thing.running;
      if (r) {
        if (!r.waiting) return { ok: false, why: 'already moving' };
        r.waiting = false;
        r.action.steps[r.index].run?.(0);
        tell(thing, 'step');
        return { ok: true, started: r.action.id };
      }
      const actions = actionsOf(thing);
      const action = actionId ? actions.find((a) => a.id === actionId) : actions[0];
      if (!action) return { ok: false, why: `nothing to do while ${thing.state}` };
      // T-3442: an action that cannot be done just now says why, and nothing moves.
      const refusal = typeof action.refuse === 'function' ? action.refuse(thing) : null;
      if (refusal) { tell(thing, 'refused'); return { ok: false, refused: true, why: refusal }; }
      if (!Array.isArray(action.steps) || !action.steps.length) {
        thing.state = action.to ?? thing.state;
        thing.last = action;
        tell(thing, 'done');
        return { ok: true, started: action.id };
      }
      thing.running = { action, index: 0, t: 0, elapsed: 0, waiting: false };
      begin(thing, 0);
      tell(thing, 'start');
      return { ok: true, started: action.id };
    },
    /** Move every running sequence on by dt seconds (0 while the clock is held). */
    update(dt) {
      for (const thing of things.values()) if (thing.running) advance(thing, dt);
    },
    on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    /** Every thing's state, for the smoke and the console. */
    snapshot() {
      return [...things.values()].map((t) => ({ id: t.id, name: t.name, kind: t.kind, state: t.state,
        running: t.running ? { action: t.running.action.id, index: t.running.index, t: t.running.t, waiting: t.running.waiting } : null }));
    },
  };
}

/**
 * The Interact key: shown while the visitor stands on foot within reach of something.
 *
 * @param {object} o
 * @param {ReturnType<typeof createInteractions>} o.interactions
 * @param {HTMLElement} [o.keyEl]        the button (#btn-interact)
 * @param {() => {e:number, n:number, bearing:number, flying:boolean} | null} o.where
 * @param {(text: string) => void} [o.say]  the HUD's status line
 * @param {() => boolean} [o.enabled]    false while the visitor is not in the town
 * @param {EventTarget} [o.keys]         where R is listened for (window)
 * @param {(target: EventTarget) => boolean} [o.isTyping]
 * @param {HTMLElement} [o.moreEl]       T-3443: where a thing's other actions get keys of
 *                                       their own (#interact-more), under the first
 * @param {Document} [o.doc]             makes those keys (document)
 */
export function createInteractKey({ interactions, keyEl = null, where, say = () => {}, enabled = () => true,
  keys = null, isTyping = () => false, moreEl = null, onExpand = () => {}, onPress = () => {}, onChoose = null, menuUp = () => false,
  others = () => 0, now = () => performance.now() / 1000, doc = globalThis.document ?? null } = {}) {
  let near = null;
  let selected = null, lastReach = -Infinity, releaseAttention = null, lookedAway = null, inReachCount = 0;
  /** Kevin 2026-12-09: until when a turn the app makes (facing a Nearby choice) is not a look away. */
  let lookHeldUntil = -Infinity;
  /** The pick, else the nearest thing in reach ahead: what the use outline marks, even when the key is a plain Interact. */
  let lead = null;
  let expanded = false;
  const menu = (o) => !!(moreEl && o?.more?.length && !o.busy && !o.waiting);
  const valid = (t) => !!t && interactions.get(t.id) === t && !!t.at && !!interactions.offer(t);
  /**
   * Kevin 2026-12-07, after first trying one press doing a lone action: "the interact menu should
   * be the list of things you can interact with ... this way if there are multiple things or not
   * in the area its a consistent behavior". So R always opens the list; only a step already under
   * way that waits on the visitor ("Press R to …") is let go by R itself, as it is not a choice.
   */
  const waitingOn = (t) => { const o = t && interactions.offer(t); return !!o?.waiting; };
  /**
   * Kevin 2026-12-07: "you can select something and look at it and walk away and its still
   * selected". A pick lasts while its target stays near and in view: it lets go once they are
   * more than SELECT_SLACK_M past arm's reach (never under SELECT_NEAR_M), or once the visitor
   * has looked more than SELECT_AWAY_DEG off them for SELECT_AWAY_S.
   */
  function keep(t, here) {
    if (!valid(t) || !here || here.flying) return false;
    const de = t.at[0] - here.e, dn = t.at[1] - here.n, d = Math.hypot(de, dn);
    if (d > Math.max(SELECT_NEAR_M, (t.reach ?? 5) + SELECT_SLACK_M)) return false;
    if (!Number.isFinite(here.bearing) || d < 0.6 || now() < lookHeldUntil) { lookedAway = null; return true; }
    const off = Math.abs((((Math.atan2(de, dn) * 180) / Math.PI - here.bearing + 540) % 360) - 180);
    if (off <= SELECT_AWAY_DEG) { lookedAway = null; return true; }
    lookedAway ??= now();
    return now() - lookedAway < SELECT_AWAY_S;
  }
  const actions = (o) => {
    const list = o ? [o.action, ...(o.more ?? [])] : [];
    return near?.kind === 'person' ? list.sort((a, b) => actionStyle(a).order - actionStyle(b).order) : list;
  };
  function expand(value) {
    if (expanded === value) return;
    expanded = value;
    if (value) releaseAttention = onExpand(near) ?? null;
    else { const release = releaseAttention; releaseAttention = null; if (typeof release === 'function') release(); }
  }
  function dismiss() { expand(false); selected = null; lookedAway = null; lastReach = -Infinity; if (onChoose) { near = null; lead = null; } paint(); }
  let shown = [];             // the actions the keys offer now, in order: [first, ...more]
  const words = keyEl?.querySelector?.('.ik-what') ?? null;
  moreEl?.setAttribute?.('role', 'group');
  moreEl?.setAttribute?.('aria-label', 'Available interactions');

  /** Kevin 2026-12-07: a pick shows a small Let go key under the key, as Escape does. */
  let clearEl = null;
  function paintClear() {
    if (!doc || !keyEl?.parentNode?.insertBefore) return;
    if (!clearEl) {
      clearEl = doc.createElement('button');
      clearEl.type = 'button';
      clearEl.id = 'btn-interact-clear';
      clearEl.className = 'chip ik-clear';
      clearEl.hidden = true;
      clearEl.addEventListener('click', (e) => { e?.preventDefault?.(); dismiss(); });
      keyEl.parentNode.insertBefore(clearEl, keyEl.nextSibling);
    }
    const want = selected && !keyEl.hidden && !menuUp() ? selected.name : '';
    if (clearEl.dataset.who === want) return;
    clearEl.dataset.who = want;
    clearEl.hidden = !want;
    clearEl.innerHTML = `${iconSvg('close', 14)}<span>Let go</span><kbd class="ik-kbd" aria-hidden="true">Esc</kbd>`;
    clearEl.setAttribute('aria-label', want ? `Let go of ${want}` : 'Let go');
    clearEl.title = want ? `Let go of ${want} (Esc)` : '';
  }

  /** T-3536: a collapsed list of all choices, each with its number and optional icon. */
  function paintMore(o) {
    if (!moreEl) return;
    const more = menu(o) && expanded ? actions(o) : [];
    const want = JSON.stringify([near?.id, ...more.map((a) => [a.id, a.label, a.iconName, a.detail])]);
    if (moreEl.dataset?.actions === want && moreEl.hidden === !more.length) return;
    if (moreEl.dataset) moreEl.dataset.actions = want;
    moreEl.hidden = !more.length;
    moreEl.replaceChildren?.();
    if (!doc) return;
    if (more.length && near.kind === 'person') {
      const head = doc.createElement('div'); head.className = 'ik-person';
      const name = doc.createElement('span'); name.textContent = near.name; name.title = near.name;
      const close = doc.createElement('button'); close.type = 'button'; close.className = 'ik-dismiss';
      close.setAttribute('aria-label', 'Dismiss person interactions'); close.innerHTML = iconSvg('close', 16);
      close.addEventListener('click', (e) => { e?.preventDefault?.(); dismiss(); keyEl?.focus?.(); });
      head.append(name, close); moreEl.appendChild(head);
    }
    more.forEach((a, i) => {
      const b = doc.createElement('button');
      b.type = 'button';
      b.className = 'chip quick-interact ik-more';
      b.dataset.action = a.id;
      const style = actionStyle(a);
      b.dataset.tone = style.tone;
      if (style.order && (!i || !actionStyle(more[i - 1]).order)) b.className += ' ik-return-first';
      const icon = doc.createElement('span'); icon.className = 'ik-icon'; icon.innerHTML = iconSvg(style.icon, 18);
      icon.setAttribute('aria-hidden', 'true'); b.append(icon);
      const w = doc.createElement('span'); w.className = 'ik-what'; w.textContent = a.label;
      const k = doc.createElement('kbd'); k.className = 'ik-kbd'; k.setAttribute('aria-hidden', 'true'); k.textContent = String(i + 1);
      b.append(w, k);
      b.setAttribute('aria-label', `Interact: ${a.label} — ${near.name}`);
      b.title = `Interact (${i + 1}): ${a.detail ?? a.label} — ${near.name}`;
      b.addEventListener('click', (e) => { e?.preventDefault?.(); press(a.id); if (!keyEl?.hidden) keyEl?.focus?.(); });
      moreEl.appendChild(b);
    });
  }

  function paint() {
    const o = near ? interactions.offer(near) : null;
    const dropdown = menu(o);
    if (!dropdown) expand(false);
    shown = o && !o.busy && !o.waiting ? actions(o) : [];
    if (keyEl && onChoose) {
      keyEl.hidden = !enabled();
      // Kevin 2026-12-07: the key is Interact and opens the Nearby list, whatever is in reach;
      // a person picked by a click or a tap, the key names them and opens their own short page;
      // a step already under way that waits on the visitor, the key says its prompt.
      const direct = near && near !== selected ? o?.label ?? null : null;
      const label = direct ?? (selected ? selected.name : 'Interact');
      keyEl.toggleAttribute('data-nearby-idle', !near && !inReachCount);
      keyEl.toggleAttribute('data-near', !!near);
      keyEl.toggleAttribute('data-selected', !!selected);
      if (words) words.textContent = label;
      else keyEl.textContent = label;
      keyEl.dataset.menu = String(!direct);
      if (near) keyEl.dataset.thing = near.id;
      else delete keyEl.dataset.thing;
      keyEl.setAttribute('aria-controls', 'nearby-panel');
      keyEl.setAttribute('aria-label', direct ? `Interact: ${direct} — ${near.name}` : selected ? `Interact with ${selected.name}` : 'Interact: what is nearby');
      keyEl.title = direct ? `Interact (R): ${direct.replace(/…$/, '')} — ${near.name}` : selected ? `Interact (R) — ${selected.name}` : 'Interact (R)';
      keyEl.setAttribute('aria-disabled', o?.busy && direct ? 'true' : 'false');
      paintClear();
    } else if (keyEl) {
      keyEl.hidden = !o;
      if (o) {
        const label = dropdown ? 'Interact' : o.label;
        if (words) words.textContent = label;
        else keyEl.textContent = label;
        keyEl.setAttribute?.('aria-expanded', String(expanded));
        if (moreEl?.id) keyEl.setAttribute?.('aria-controls', moreEl.id);
        if (keyEl.dataset) keyEl.dataset.menu = String(dropdown);
        keyEl.setAttribute?.('aria-label', dropdown ? `Interact with ${near.name}` : `Interact: ${o.label} — ${near.name}`);
        keyEl.title = dropdown ? `Interact (R) — ${near.name}` : `Interact (R): ${o.label.replace(/…$/, '')} — ${near.name}`;
        keyEl.setAttribute?.('aria-disabled', o.busy ? 'true' : 'false');
        if (keyEl.dataset) keyEl.dataset.thing = near.id;
      }
    }
    paintMore(o);
  }

  /** Re-read who is in reach. Cheap: a handful of things, a distance each. */
  function refresh() {
    const here = enabled() ? where?.() : null;
    if (onChoose) {
      // Kevin 2026-12-07: what the key does is what is in reach now; a pick lasts only while kept.
      if (selected && !keep(selected, here)) { selected = null; lookedAway = null; }
      let next = null;
      inReachCount = 0; lead = selected;
      if (here && !here.flying) {
        const list = interactions.nearby(here.e, here.n, here.bearing);
        inReachCount = list.length + (Number(others(list)) || 0);
        next = selected ?? list.find(waitingOn) ?? null;
        lead = selected ?? list[0] ?? null;
      }
      if (next !== near) { expand(false); near = next; }
      paint();
      return near;
    }
    if (!valid(selected)) selected = null;
    let next = null;
    if (here && !here.flying) {
      const nearest = interactions.nearest(here.e, here.n, here.bearing);
      const distance = near?.at ? Math.hypot(near.at[0] - here.e, near.at[1] - here.n) : Infinity;
      if (near === nearest) lastReach = now();
      const retained = near?.kind === 'person' && valid(near)
        && (expanded || (now() - lastReach < PERSON_GRACE_S && distance < (near.reach ?? 5) + 6));
      if (selected && !keep(selected, here)) selected = null;
      next = selected ?? (retained ? near : nearest);
      if (next === nearest) lastReach = now();
    } else selected = null;
    if (next !== near) { expand(false); near = next; }
    paint();
    return near;
  }

  /** Press Interact: the first action, or (T-3443) the one named. */
  function press(actionId = null) {
    const thing = refresh();
    if (!thing) return { ok: false, why: 'nothing in reach' };
    expand(false);
    const res = interactions.act(thing, actionId);
    if (res.refused) say(res.why);
    else if (res.ok) { try { onPress(thing, res); } catch { /* a watcher never stops the key */ } }
    paint();
    return res;
  }

  const off = interactions.on((thing, event) => {
    if (thing === near) paint();
    if (event !== 'done') return;
    const said = thing.last?.said;
    const text = typeof said === 'function' ? said(thing) : said ?? `${thing.name} ${thing.state}`;
    if (text) say(text);
  });
  function toggle() {
    refresh();
    if (onChoose) {
      // A step waiting on the visitor: let it go. A pick: its own page. Else, always, the list.
      if (near && !selected && !menuUp()) { press(); return; }
      if (onChoose(selected)) return;
    }
    if (menu(near && interactions.offer(near))) { expand(!expanded); paint(); }
    else press();
  }
  const onClick = (e) => { e?.preventDefault?.(); toggle(); };
  keyEl?.addEventListener?.('click', onClick);
  const onKey = (e) => {
    if (e.defaultPrevented || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    // T-3978: while the Nearby menu is up, Escape and the numbers are the menu's.
    if (menuUp() && e.code !== INTERACT_KEY) return;
    if (e.code === 'Escape' && (expanded || selected)) {
      dismiss(); keyEl?.focus?.(); e.preventDefault?.(); return;
    }
    const digit = /^Digit([1-9])$/.exec(e.code ?? '');
    if (e.code !== INTERACT_KEY && !digit) return;
    if (isTyping(e.target)) return;
    if (!enabled()) return;
    if (!refresh() && !(onChoose && e.code === INTERACT_KEY)) return;
    if (digit) {
      // 1 is the first action, 2 the next …; a number nothing answers to is left alone.
      const action = shown[Number(digit[1]) - 1];
      if (!action || shown.length < 2 || (menu(interactions.offer(near)) && !expanded)) return;
      e.preventDefault?.();
      press(action.id);
      return;
    }
    e.preventDefault?.();
    toggle();
  };
  keys?.addEventListener?.('keydown', onKey);

  return {
    get current() { return near; },
    get lead() { return onChoose ? lead : near; },
    /** Available action ids, in the order shown when the list opens. */
    get choices() { return shown.map((a) => a.id); },
    refresh,
    press,
    /** A deliberate figure/card pick holds the key while they stay near and in view (keep()). */
    select(id) {
      const target = interactions.get(id);
      if (target?.kind !== 'person' || !valid(target)) return false;
      if (target !== near) expand(false);
      selected = target; near = target; lookedAway = null; paint(); return true;
    },
    /** The person picked by a click or a tap, while the pick lasts. */
    get selected() { return selected; },
    /** Kevin 2026-12-09: the view is being turned for the visitor (to face what they chose in
     *  Nearby) for `seconds`: the look-away clock starts again only after it. */
    holdLook(seconds = 0.5) { lookHeldUntil = Math.max(lookHeldUntil, now() + Math.max(0, Number(seconds) || 0)); lookedAway = null; },
    dismiss,
    dispose() {
      dismiss();
      off();
      keyEl?.removeEventListener?.('click', onClick);
      keys?.removeEventListener?.('keydown', onKey);
      moreEl?.replaceChildren?.();
      clearEl?.remove?.();
    },
  };
}
