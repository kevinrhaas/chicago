/**
 * Free roam's starting place (the owner, 2026-12-07: "start 1871 at a more impressive view …
 * free roam starting at … and a list of the coolest, best rendered or most interesting places").
 *
 * A scene may name `roam_starts` (data/scene.schema.json): anchor ids, in the order Home lists
 * them, with a `default` and, for a phone, a `phone_default` (a lighter view to land in). Home
 * shows the list as one "Starting at" choice under Free roam; the choice is kept per year on
 * this device. Free roam from Home `arm()`s the start; entering the town `take()`s it once, so
 * every other way in (a tour, the fire roams, a link into an app) keeps its own place.
 * A scene without the list has none of this, and Free roam keeps the scene's `spawn`.
 */
export function roamStarts(scene, { phone = false, store = null, initialAnchor = null } = {}) {
  const cfg = scene?.roam_starts;
  if (!cfg || !Array.isArray(cfg.ids) || !cfg.ids.length) return null;
  const anchors = new Map((scene.anchors ?? []).map((a) => [a.id, a]));
  const item = (a) => ({ id: a.id, label: a.label ?? a.id, short: a.short ?? a.label ?? a.id });
  const list = cfg.ids.map((id) => anchors.get(id)).filter(Boolean).map(item);
  const choice = startChoice({ key: `chicago4d.roamStart.${scene.id}`, list, store,
    defaults: [phone ? cfg.phone_default : null, cfg.default] });
  if (!choice) return null;
  // A shared link or a district transfer takes precedence on this page. Show its
  // actual viewpoint in the picker, but leave the saved start alone until a pick.
  const linked = anchors.get(initialAnchor?.id);
  const extra = linked && !cfg.ids.includes(linked.id) ? item(linked) : null;
  let linkedId = linked?.id;
  const current = () => linkedId ?? choice.current();
  let armed = false;
  return {
    ...choice,
    current,
    list: () => extra ? [{ ...extra }, ...choice.list()] : choice.list(),
    pick(id) {
      if (extra && id === extra.id) { linkedId = id; return true; }
      if (!choice.pick(id)) return false;
      linkedId = null;
      return true;
    },
    /** Free roam from Home: the next way into the town starts at the chosen place. */
    arm() { armed = true; },
    disarm() { armed = false; },
    /** Entering the town: the armed start, once (null when Free roam did not ask). */
    take() { const id = armed ? current() : null; armed = false; return id; },
  };
}

/**
 * One roam's starting place, chosen from `list` ({ id, label, short }) and kept on this device
 * at `key`: the first of `defaults` the list has (else its first) until one is picked. The owner,
 * 2026-12-07: "could it be also for during and after the fire? … There would be a default start
 * like the barn for the fire": 1871's Great Fire and After the fire roams choose theirs with this.
 */
export function startChoice({ key, list = [], defaults = [], store = null } = {}) {
  const items = (Array.isArray(list) ? list : []).filter((s) => s && s.id);
  if (!items.length) return null;
  const has = (id) => items.some((s) => s.id === id);
  const fallback = [...defaults, items[0].id].find((id) => id && has(id));
  let chosen = null;
  try { chosen = store?.getItem(key) ?? null; } catch { chosen = null; }
  if (!has(chosen)) chosen = null;
  return {
    list: () => items.map((s) => ({ ...s })),
    defaultId: fallback,
    current: () => chosen ?? fallback,
    pick(id) {
      if (!has(id)) return false;
      chosen = id;
      try { store?.setItem(key, id); } catch { /* the choice still holds for this page */ }
      return true;
    },
  };
}
