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
export function roamStarts(scene, { phone = false, store = null } = {}) {
  const cfg = scene?.roam_starts;
  if (!cfg || !Array.isArray(cfg.ids) || !cfg.ids.length) return null;
  const anchors = new Map((scene.anchors ?? []).map((a) => [a.id, a]));
  const list = cfg.ids.map((id) => anchors.get(id)).filter(Boolean)
    .map((a) => ({ id: a.id, label: a.label ?? a.id, short: a.short ?? a.label ?? a.id }));
  if (!list.length) return null;
  const has = (id) => list.some((s) => s.id === id);
  const key = `chicago4d.roamStart.${scene.id}`;
  const fallback = [phone ? cfg.phone_default : null, cfg.default, list[0].id].find((id) => id && has(id));
  let chosen = null;
  try { chosen = store?.getItem(key) ?? null; } catch { chosen = null; }
  if (!has(chosen)) chosen = null;
  let armed = false;
  return {
    list: () => list.map((s) => ({ ...s })),
    defaultId: fallback,
    current: () => chosen ?? fallback,
    pick(id) {
      if (!has(id)) return false;
      chosen = id;
      try { store?.setItem(key, id); } catch { /* the choice still holds for this page */ }
      return true;
    },
    /** Free roam from Home: the next way into the town starts at the chosen place. */
    arm() { armed = true; },
    disarm() { armed = false; },
    /** Entering the town: the armed start, once (null when Free roam did not ask). */
    take() { const id = armed ? (chosen ?? fallback) : null; armed = false; return id; },
  };
}
